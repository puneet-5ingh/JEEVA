import type { Prisma, ShipmentStatus } from "@prisma/client";
import { queueCustomerWhatsAppNotification, queueOwnerOrderAlert } from "@/lib/order-notifications";
import { deriveOrderStatus } from "@/lib/shipment-workflow";
import { consumeForShipment } from "@/lib/inventory/stock-engine";
import {
  mapCourierStatus,
  nextParcelStatus,
  PARCEL_STATUS_LABELS,
  type ParcelStatus,
} from "@/lib/fulfilment/tracking-status";

export type TrackingInput = {
  shipmentId: string;
  providerStatusLabel: string;
  occurredAt: Date;
  location?: string | null;
  note?: string | null;
  /** Stable key for this provider event (dedupe). */
  providerEventKey: string;
  source: "shiprocket-webhook" | "shiprocket-sync";
  /** Optional courier ETA from the provider. */
  etd?: Date | null;
};

export type TrackingOutcome =
  | { result: "duplicate" }
  | { result: "recorded"; statusChanged: false; reason: "informational" | "unknown" | "ignored" }
  | { result: "recorded"; statusChanged: true; status: ParcelStatus; orderStatus: string | null };

const NOTIFY_CUSTOMER: ReadonlySet<ParcelStatus> = new Set([
  "PICKED_UP",
  "OUT_FOR_DELIVERY",
  "NDR",
  "DELIVERED",
  "RTO_INITIATED",
  "LOST",
  "DAMAGED",
]);

const ALERT_OWNER: ReadonlySet<ParcelStatus> = new Set(["NDR", "RTO_INITIATED", "RTO_DELIVERED", "LOST", "DAMAGED"]);

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && (error as { code?: string }).code === "P2002";
}

/**
 * Apply one courier tracking event inside a transaction. Idempotent per
 * (shipmentId, providerEventKey); never regresses parcel status; recomputes
 * the master order status from all parcels.
 */
export async function applyTrackingEvent(
  tx: Prisma.TransactionClient,
  input: TrackingInput,
): Promise<TrackingOutcome> {
  const shipment = await tx.shipment.findUnique({
    where: { id: input.shipmentId },
    include: {
      order: { select: { id: true, orderNumber: true, status: true, email: true, phone: true, userId: true, isDemo: true } },
    },
  });
  if (!shipment) throw new Error("SHIPMENT_NOT_FOUND");

  const mapped = mapCourierStatus(input.providerStatusLabel);
  // Out-of-order or replayed events are recorded for history but never move
  // status or overwrite the latest courier state.
  const stale = shipment.lastEventAt !== null && input.occurredAt.getTime() < shipment.lastEventAt.getTime();
  const target = !stale && mapped.kind === "status" ? nextParcelStatus(shipment.status, mapped.status) : null;
  const eventStatus = (target ?? shipment.status) as ShipmentStatus;
  // Format is "Courier: <label> (<internal detail>)". Customer tracking shows only
  // <label>; raw scan activity and review flags stay inside the parentheses.
  const internal = [
    input.note ? input.note.slice(0, 260) : null,
    mapped.kind === "unknown" ? "unrecognised courier status: needs review" : null,
    stale ? "older than latest event: history only" : null,
    !stale && mapped.kind === "status" && !target ? "ignored: would regress or repeat parcel status" : null,
  ].filter(Boolean);
  const safeLabel = input.providerStatusLabel.replace(/[()]/g, " ").trim().slice(0, 160);
  const note = `Courier: ${safeLabel}${internal.length ? ` (${internal.join("; ").replace(/[()]/g, " ")})` : ""}`;

  try {
    await tx.shipmentEvent.create({
      data: {
        shipmentId: shipment.id,
        status: eventStatus,
        // First-mile and out-of-order scans can carry the supplier's city: never store their location.
        location:
          stale ||
          mapped.kind !== "status" ||
          mapped.status === "PICKED_UP" ||
          mapped.status === "CREATED"
            ? null
            : input.location?.slice(0, 120) || null,
        note: note.slice(0, 500),
        occurredAt: input.occurredAt,
        source: input.source,
        providerEventKey: input.providerEventKey.slice(0, 190),
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { result: "duplicate" };
    throw error;
  }

  const baseUpdate: Prisma.ShipmentUpdateManyMutationInput = stale
    ? { lastSyncedAt: new Date() }
    : {
        providerStatus: input.providerStatusLabel.slice(0, 120),
        lastEventAt: input.occurredAt,
        lastSyncedAt: new Date(),
        ...(input.etd ? { estimatedDeliveryAt: input.etd } : {}),
      };

  if (!target) {
    await tx.shipment.updateMany({ where: { id: shipment.id }, data: baseUpdate });
    if (mapped.kind === "unknown" && !stale) {
      await queueOwnerOrderAlert(tx, {
        type: "SHIPMENT_UNKNOWN_STATUS",
        title: "Courier sent an unrecognised status",
        body: `Order ${shipment.order.orderNumber}: courier status "${input.providerStatusLabel}". Please review.`,
        dedupeKey: `ship-unknown-${shipment.id}-${input.providerEventKey}`.slice(0, 190),
        data: { orderId: shipment.order.id, shipmentId: shipment.id },
      });
    }
    return {
      result: "recorded",
      statusChanged: false,
      reason: mapped.kind === "informational" ? "informational" : mapped.kind === "unknown" ? "unknown" : "ignored",
    };
  }

  const now = new Date();
  const changed = await tx.shipment.updateMany({
    where: { id: shipment.id, status: shipment.status },
    data: {
      ...baseUpdate,
      status: target,
      ...(target === "PICKED_UP" && !shipment.shippedAt ? { shippedAt: input.occurredAt } : {}),
      ...(target === "DELIVERED" ? { deliveredAt: input.occurredAt } : {}),
      ...(target === "NDR" ? { ndrAttempts: { increment: 1 }, ndrReason: (input.note || input.providerStatusLabel).slice(0, 300) } : {}),
      ...(target === "RTO_INITIATED" ? { rtoInitiatedAt: input.occurredAt } : {}),
      ...(target === "CANCELLED" ? { cancelledAt: now, bookingState: "CANCELLED" } : {}),
    },
  });
  if (changed.count !== 1) throw new Error("SHIPMENT_CHANGED");

  if (target === "PICKED_UP") {
    const parcelLines = await tx.shipmentItem.findMany({
      where: { shipmentId: shipment.id },
      select: { quantity: true, orderItem: { select: { variantId: true } } },
    });
    await consumeForShipment(tx, {
      orderId: shipment.order.id,
      shipmentId: shipment.id,
      items: parcelLines.map((line) => ({ variantId: line.orderItem.variantId, quantity: line.quantity })),
    });
  }

  // Recompute the master order from every parcel.
  const parcels = await tx.shipment.findMany({ where: { orderId: shipment.order.id }, select: { status: true } });
  const nextOrder = deriveOrderStatus(shipment.order.status, parcels.map((p) => p.status));
  let orderStatus: string | null = null;
  if (nextOrder && nextOrder !== shipment.order.status) {
    const orderChanged = await tx.order.updateMany({
      where: { id: shipment.order.id, status: shipment.order.status },
      data: { status: nextOrder },
    });
    if (orderChanged.count === 1) {
      orderStatus = nextOrder;
      await tx.orderStatusHistory.create({
        data: {
          orderId: shipment.order.id,
          status: nextOrder,
          note:
            nextOrder === "DELIVERED"
              ? "All parcels delivered (courier confirmed)."
              : nextOrder === "RETURNED"
                ? "All parcels returned to origin (courier confirmed)."
                : nextOrder === "SHIPPED"
                  ? "Courier picked up the first parcel."
                  : "All remaining parcels are out for delivery.",
          source: input.source,
        },
      });
    }
  }

  if (!shipment.order.isDemo && NOTIFY_CUSTOMER.has(target)) {
    const label = PARCEL_STATUS_LABELS[target] ?? target;
    const body =
      target === "NDR"
        ? `Order ${shipment.order.orderNumber}: the courier could not deliver your parcel today. They will try again, or contact JEEVA support to update delivery details.`
        : `Order ${shipment.order.orderNumber}: ${label}.${shipment.trackingNumber ? ` Tracking: ${shipment.trackingNumber}.` : ""}`;
    const dedupeKey = `ship-${shipment.id}-${target}-${input.providerEventKey}`.slice(0, 180);
    await tx.notification.createMany({
      data: [{
        audience: "USER",
        userId: shipment.order.userId,
        channel: "EMAIL",
        type: "SHIPMENT_STATUS_UPDATED",
        title: `Your JEEVA order: ${label}`,
        body,
        recipient: shipment.order.email,
        status: "PENDING",
        dedupeKey: dedupeKey + "-email",
        data: { orderId: shipment.order.id, shipmentId: shipment.id, shipmentStatus: target },
      }],
      skipDuplicates: true,
    });
    await queueCustomerWhatsAppNotification(tx, {
      userId: shipment.order.userId,
      phone: shipment.order.phone,
      type: "SHIPMENT_STATUS_UPDATED",
      title: `Your JEEVA order: ${label}`,
      body,
      dedupeKey,
      data: { orderId: shipment.order.id, shipmentId: shipment.id, shipmentStatus: target },
    });
  }

  if (ALERT_OWNER.has(target)) {
    await queueOwnerOrderAlert(tx, {
      type: `SHIPMENT_${target}`,
      title: `Parcel ${PARCEL_STATUS_LABELS[target] ?? target}`,
      body: `Order ${shipment.order.orderNumber}, AWB ${shipment.trackingNumber ?? "n/a"}: ${input.providerStatusLabel}${input.note ? ` (${input.note.slice(0, 160)})` : ""}.`,
      dedupeKey: `owner-ship-${shipment.id}-${target}-${input.providerEventKey}`.slice(0, 180),
      data: { orderId: shipment.order.id, shipmentId: shipment.id },
    });
    await tx.notification.createMany({
      data: [{
        audience: "OWNER",
        channel: "IN_APP",
        type: `SHIPMENT_${target}`,
        title: `Parcel ${PARCEL_STATUS_LABELS[target] ?? target}: ${shipment.order.orderNumber}`,
        body: `${input.providerStatusLabel}${input.note ? `: ${input.note.slice(0, 200)}` : ""}`,
        dedupeKey: `inapp-ship-${shipment.id}-${target}-${input.providerEventKey}`.slice(0, 180),
        data: { orderId: shipment.order.id, shipmentId: shipment.id },
      }],
      skipDuplicates: true,
    });
  }

  return { result: "recorded", statusChanged: true, status: target, orderStatus };
}
