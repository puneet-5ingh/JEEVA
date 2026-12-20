import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { toPaise } from "@/lib/money";
import { isShiprocketConfigured, shiprocketRaw } from "@/lib/shiprocket";
import {
  allocateParcelMoney,
  buildAdhocOrderPayload,
  buildChannelOrderId,
  parseDefaultDimensions,
  pick,
  pickString,
  providerErrorMessage,
  type ParcelDimensions,
  type ParcelMoney,
} from "@/lib/fulfilment/shiprocket-payload";

/**
 * Shiprocket booking state machine (Shipment.bookingState):
 *
 *   null ─► ORDER_PENDING ─► ORDER_CREATED ─► AWB_ASSIGNED ─► PICKUP_REQUESTED ─► (MANIFESTED)
 *                │                │                │
 *                └── UNCERTAIN ◄──┴────────────────┘   (timeout: reconcile before any retry)
 *   any pre-pickup state ─► CANCELLED
 *
 * Rules:
 *  - Every provider id is persisted immediately after it is received.
 *  - A step that timed out is never repeated blindly: the provider is queried
 *    by our deterministic channel order id first.
 *  - A DB lease (bookingLockedUntil) prevents two admins/workers booking the same parcel.
 *  - Nothing here marks a parcel picked up or delivered; only courier tracking does.
 */

export type BookingState =
  | "ORDER_PENDING"
  | "ORDER_CREATED"
  | "AWB_ASSIGNED"
  | "PICKUP_REQUESTED"
  | "MANIFESTED"
  | "UNCERTAIN"
  | "FAILED"
  | "CANCELLED";

export type BookingResult = {
  ok: boolean;
  bookingState: string | null;
  message: string;
  awb?: string | null;
  courier?: string | null;
};

const LEASE_MS = 90_000;
const BOOKABLE_ORDER_STATUSES = new Set(["CONFIRMED", "PROCESSING", "PACKING", "SHIPPED"]);

class BookingError extends Error {
  constructor(message: string, readonly code: string, readonly uncertain = false) {
    super(message);
  }
}

function configDimensions(): Omit<ParcelDimensions, "weightGrams"> {
  return (
    parseDefaultDimensions(process.env.SHIPROCKET_DEFAULT_DIMENSIONS_CM) ?? {
      lengthCm: 30,
      breadthCm: 25,
      heightCm: 5,
    }
  );
}

/** Acquire an exclusive, expiring lease on one parcel. Returns the lease token or null. */
async function acquireLease(shipmentId: string): Promise<string | null> {
  const now = new Date();
  const token = randomUUID();
  const result = await db.shipment.updateMany({
    where: {
      id: shipmentId,
      OR: [{ bookingLockedUntil: null }, { bookingLockedUntil: { lt: now } }],
    },
    data: { bookingLockedUntil: new Date(now.getTime() + LEASE_MS), bookingLeaseToken: token },
  });
  return result.count === 1 ? token : null;
}

/** Extend the lease before each provider call; throws if another worker took it over. */
async function renewLease(shipmentId: string, token: string) {
  const result = await db.shipment.updateMany({
    where: { id: shipmentId, bookingLeaseToken: token },
    data: { bookingLockedUntil: new Date(Date.now() + LEASE_MS) },
  });
  if (result.count !== 1) throw new BookingError("Another booking attempt took over this parcel. Refresh and check its state.", "LEASE_LOST");
}

async function releaseLease(shipmentId: string, token: string) {
  await db.shipment.updateMany({
    where: { id: shipmentId, bookingLeaseToken: token },
    data: { bookingLockedUntil: null, bookingLeaseToken: null },
  });
}

async function audit(actorId: string | null, action: string, shipmentId: string, after: Prisma.InputJsonValue) {
  await db.auditLog.create({
    data: { actorId, action, entity: "Shipment", entityId: shipmentId, after },
  });
}



/** Persist booking state; only the lease holder may write. */
async function setState(shipmentId: string, lease: string, data: Prisma.ShipmentUpdateManyMutationInput) {
  if (!lease) throw new BookingError("Booking lease missing.", "LEASE_LOST");
  const result = await db.shipment.updateMany({ where: { id: shipmentId, bookingLeaseToken: lease }, data: { ...data, lastSyncedAt: new Date() } });
  if (result.count !== 1) throw new BookingError("Booking lease lost while saving state. Refresh and check this parcel.", "LEASE_LOST");
}

async function loadShipment(shipmentId: string) {
  return db.shipment.findUnique({
    where: { id: shipmentId },
    include: {
      order: {
        select: {
          id: true,
          orderNumber: true,
          status: true,
          isDemo: true,
          email: true,
          phone: true,
          placedAt: true,
          shippingAddress: true,
          shippingTotal: true,
          codFee: true,
          discountTotal: true,
          grandTotal: true,
          payments: { select: { provider: true, status: true } },
          items: { select: { id: true, quantity: true } },
          shipments: {
            select: { id: true, status: true, parcelValue: true, items: { select: { orderItemId: true, quantity: true, orderItem: { select: { unitPrice: true } } } } },
            orderBy: { createdAt: "asc" },
          },
        },
      },
      pickupAddress: true,
      items: {
        include: {
          orderItem: { include: { product: { select: { weightGrams: true, hsnCode: true } } } },
        },
      },
    },
  });
}

type LoadedShipment = NonNullable<Awaited<ReturnType<typeof loadShipment>>>;

function addressField(address: Prisma.JsonValue, key: string): string {
  if (address && typeof address === "object" && !Array.isArray(address)) {
    const value = (address as Record<string, unknown>)[key];
    return typeof value === "string" ? value : "";
  }
  return "";
}

function parcelSubtotalPaise(items: { quantity: number; orderItem: { unitPrice: Prisma.Decimal } }[]): number {
  return items.reduce((sum, item) => sum + toPaise(item.orderItem.unitPrice) * item.quantity, 0);
}

/**
 * Allocate order-level charges/discount across ALL parcels of the order once,
 * verify every order item is fully assigned to parcels and the parcel totals
 * equal the order grand total to the paisa, then return this parcel's money.
 * If this parcel already has a fixed value (from an earlier booking), it is reused.
 */
function parcelMoneyFor(shipment: LoadedShipment): ParcelMoney {
  const order = shipment.order;
  const parcels = order.shipments.filter((parcel) => parcel.status !== "CANCELLED");

  const assigned = new Map<string, number>();
  for (const parcel of parcels) {
    for (const link of parcel.items) assigned.set(link.orderItemId, (assigned.get(link.orderItemId) ?? 0) + link.quantity);
  }
  for (const item of order.items) {
    if ((assigned.get(item.id) ?? 0) !== item.quantity) {
      throw new BookingError("Some order items are not assigned to a parcel (or quantities differ). Fix the parcel split before booking.", "PARCEL_SPLIT_INCOMPLETE");
    }
  }

  const allocation = allocateParcelMoney({
    parcelSubtotalsPaise: parcels.map((parcel) => parcelSubtotalPaise(parcel.items)),
    orderChargesPaise: toPaise(order.shippingTotal) + toPaise(order.codFee),
    orderDiscountPaise: toPaise(order.discountTotal),
  });
  const sum = allocation.reduce((total, parcel) => total + parcel.totalPaise, 0);
  if (sum !== toPaise(order.grandTotal)) {
    throw new BookingError(
      `Parcel amounts (₹${(sum / 100).toFixed(2)}) do not match the order total (₹${Number(order.grandTotal).toFixed(2)}). Booking stopped so COD is not under- or over-collected.`,
      "PARCEL_TOTAL_MISMATCH",
    );
  }
  const index = parcels.findIndex((parcel) => parcel.id === shipment.id);
  const money = index >= 0 ? allocation[index] : undefined;
  if (!money) throw new BookingError("This parcel is cancelled.", "PARCEL_CANCELLED");

  // A value fixed at an earlier booking wins, so re-bookings never change the COD amount.
  if (shipment.parcelValue !== null) {
    const fixed = toPaise(shipment.parcelValue);
    if (fixed !== money.totalPaise) {
      throw new BookingError(
        `This parcel was first booked for ₹${(fixed / 100).toFixed(2)} but now calculates to ₹${(money.totalPaise / 100).toFixed(2)}. Review the order before rebooking.`,
        "PARCEL_VALUE_CHANGED",
      );
    }
  }
  return money;
}

function buildPayload(shipment: LoadedShipment, channelOrderId: string, dims: ParcelDimensions) {
  const order = shipment.order;
  const pickupLocation = shipment.pickupAddress?.shiprocketPickupLocation?.trim();
  if (!pickupLocation) {
    throw new BookingError(
      "This parcel's pickup address has no Shiprocket pickup location name. Add the exact nickname from your Shiprocket panel under Admin → Shipping → Pickup addresses.",
      "PICKUP_LOCATION_MISSING",
    );
  }

  const money = parcelMoneyFor(shipment);

  const isCod = order.payments.some((payment) => payment.provider === "COD");
  const isPrepaidCaptured = order.payments.some((payment) => payment.provider === "RAZORPAY" && payment.status === "CAPTURED");
  if (!isCod && !isPrepaidCaptured) {
    throw new BookingError("Payment is not confirmed for this order. Prepaid orders must be captured before booking.", "PAYMENT_NOT_CONFIRMED");
  }

  const address = order.shippingAddress;
  return buildAdhocOrderPayload({
    channelOrderId,
    placedAt: order.placedAt,
    pickupLocation,
    customer: {
      fullName: addressField(address, "fullName"),
      email: order.email,
      phone: addressField(address, "phone") || order.phone || "",
      line1: addressField(address, "line1"),
      line2: addressField(address, "line2") || null,
      landmark: addressField(address, "landmark") || null,
      city: addressField(address, "city"),
      state: addressField(address, "state"),
      pincode: addressField(address, "pincode"),
    },
    lines: shipment.items.map((item) => ({
      title: item.orderItem.titleSnapshot,
      sku: item.orderItem.skuSnapshot,
      quantity: item.quantity,
      unitPricePaise: toPaise(item.orderItem.unitPrice),
      hsn: item.orderItem.product.hsnCode,
    })),
    money,
    paymentMethod: isCod ? "COD" : "Prepaid",
    dimensions: dims,
  });
}

/** Look up an existing provider order by our deterministic channel order id. */
async function findProviderOrder(channelOrderId: string): Promise<{ providerOrderId: string; providerShipmentId: string | null; awb: string | null; courier: string | null } | null> {
  const res = await shiprocketRaw(`/orders?search=${encodeURIComponent(channelOrderId)}&per_page=10`, { method: "GET" });
  if (!res.ok) {
    throw new BookingError(
      res.uncertain
        ? "Shiprocket could not be reached to check for an existing booking. Try again shortly."
        : providerErrorMessage(res.data, "Could not check Shiprocket for an existing booking."),
      "RECONCILE_FAILED",
      res.uncertain,
    );
  }
  const list = pick(res.data, "data");
  if (!Array.isArray(list)) return null;
  for (const row of list) {
    if (pickString(row, "channel_order_id") !== channelOrderId) continue;
    const providerOrderId = pickString(row, "id");
    if (!providerOrderId) continue;
    return {
      providerOrderId,
      providerShipmentId: pickString(row, "shipments", 0, "id"),
      awb: pickString(row, "shipments", 0, "awb"),
      courier: pickString(row, "shipments", 0, "courier"),
    };
  }
  return null;
}

async function stepCreateOrder(shipment: LoadedShipment, dims: ParcelDimensions, lease: string) {
  const generation = shipment.bookingAttempt + 1;
  const channelOrderId = shipment.channelOrderId ?? buildChannelOrderId(shipment.order.orderNumber, shipment.id, generation);
  const payload = buildPayload(shipment, channelOrderId, dims);
  const valuePaise = parcelMoneyFor(shipment).totalPaise;

  // Persist intent before calling out, so a crash leaves a reconcilable record.
  await setState(shipment.id, lease, {
    channelOrderId,
    bookingState: "ORDER_PENDING",
    bookingAttempt: generation,
    parcelValue: new Prisma.Decimal(valuePaise).div(100),
    weightGrams: dims.weightGrams,
    lengthCm: dims.lengthCm,
    breadthCm: dims.breadthCm,
    heightCm: dims.heightCm,
    lastProviderError: null,
  });

  const res = await shiprocketRaw("/orders/create/adhoc", { method: "POST", body: JSON.stringify(payload) });
  if (res.uncertain) {
    await setState(shipment.id, lease, { bookingState: "UNCERTAIN", lastProviderError: "Shiprocket did not respond while creating the order. Reconcile before retrying." });
    throw new BookingError("Shiprocket did not respond. The booking will be checked against Shiprocket before any retry.", "UNCERTAIN", true);
  }
  const providerOrderId = pickString(res.data, "order_id");
  // Only a 4xx validation rejection is a definite "not created". 5xx, 408, 429
  // or a 2xx without an order id may have created the order: reconcile.
  const definiteRejection = res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429;
  if (!providerOrderId && !definiteRejection) {
    await setState(shipment.id, lease, {
      bookingState: "UNCERTAIN",
      lastProviderError: `Shiprocket returned an unclear response (HTTP ${res.status}). Reconcile before retrying.`,
    });
    throw new BookingError("Shiprocket's response was unclear. The booking will be checked against Shiprocket before any retry.", "UNCERTAIN", true);
  }
  if (!providerOrderId) {
    const message = providerErrorMessage(res.data, `Shiprocket rejected the order (HTTP ${res.status}).`);
    // Duplicate channel order id means it already exists: reconcile instead of failing.
    if (/already exist|duplicate/i.test(message)) {
      const found = await findProviderOrder(channelOrderId);
      if (found) {
        await setState(shipment.id, lease, {
          providerOrderId: found.providerOrderId,
          externalShipmentId: found.providerShipmentId,
          bookingState: found.awb ? "AWB_ASSIGNED" : "ORDER_CREATED",
          ...(found.awb ? { trackingNumber: found.awb, courier: found.courier } : {}),
        });
        return;
      }
    }
    await setState(shipment.id, lease, { bookingState: "FAILED", lastProviderError: message });
    throw new BookingError(message, "CREATE_ORDER_FAILED");
  }

  await setState(shipment.id, lease, {
    providerOrderId,
    externalShipmentId: pickString(res.data, "shipment_id"),
    bookingState: "ORDER_CREATED",
    providerStatus: pickString(res.data, "status"),
  });
}

async function stepReconcile(shipment: LoadedShipment, lease: string) {
  if (!shipment.channelOrderId) {
    await setState(shipment.id, lease, { bookingState: null, lastProviderError: null });
    return;
  }
  const found = await findProviderOrder(shipment.channelOrderId);
  if (!found) {
    // Provider never created it: safe to create again with the same channel order id.
    await setState(shipment.id, lease, { bookingState: null, lastProviderError: null });
    return;
  }
  await setState(shipment.id, lease, {
    providerOrderId: found.providerOrderId,
    externalShipmentId: found.providerShipmentId,
    bookingState: found.awb ? "AWB_ASSIGNED" : "ORDER_CREATED",
    lastProviderError: null,
    ...(found.awb && !shipment.trackingNumber
      ? { trackingNumber: found.awb, courier: found.courier, trackingUrl: `https://shiprocket.co/tracking/${encodeURIComponent(found.awb)}` }
      : {}),
  });
}

async function stepAssignAwb(shipment: LoadedShipment, lease: string, courierCompanyId?: number) {
  if (!shipment.externalShipmentId) throw new BookingError("Shiprocket shipment id is missing. Reconcile this parcel.", "SHIPMENT_ID_MISSING");
  const res = await shiprocketRaw("/courier/assign/awb", {
    method: "POST",
    body: JSON.stringify({
      shipment_id: Number(shipment.externalShipmentId),
      ...(courierCompanyId ? { courier_id: courierCompanyId } : {}),
    }),
  });
  if (res.uncertain) {
    await setState(shipment.id, lease, { bookingState: "UNCERTAIN", lastProviderError: "Shiprocket did not respond while assigning AWB." });
    throw new BookingError("Shiprocket did not respond while assigning the AWB. Reconcile before retrying.", "UNCERTAIN", true);
  }
  const awb = pickString(res.data, "response", "data", "awb_code");
  const definiteRejection = res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429;
  const alreadyAssigned = /already/i.test(providerErrorMessage(res.data, ""));
  if (!awb && (!definiteRejection || alreadyAssigned)) {
    // The AWB may exist at Shiprocket: reconcile (reads it from the order) instead of re-assigning.
    await setState(shipment.id, lease, {
      bookingState: "UNCERTAIN",
      lastProviderError: `AWB response unclear (HTTP ${res.status}). Reconcile to read the AWB from Shiprocket.`,
    });
    throw new BookingError("Shiprocket's AWB response was unclear. Continue booking to reconcile.", "UNCERTAIN", true);
  }
  if (!awb) {
    const message = providerErrorMessage(res.data, `AWB assignment failed (HTTP ${res.status}).`);
    await setState(shipment.id, lease, { lastProviderError: message });
    throw new BookingError(message, "AWB_FAILED");
  }
  const courier = pickString(res.data, "response", "data", "courier_name");
  const courierId = Number(pickString(res.data, "response", "data", "courier_company_id"));
  await setState(shipment.id, lease, {
    trackingNumber: awb,
    courier,
    courierCompanyId: Number.isInteger(courierId) ? courierId : null,
    trackingUrl: `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`,
    bookingState: "AWB_ASSIGNED",
    lastProviderError: null,
  });
}

async function stepRequestPickup(shipment: LoadedShipment, lease: string) {
  const res = await shiprocketRaw("/courier/generate/pickup", {
    method: "POST",
    body: JSON.stringify({ shipment_id: [Number(shipment.externalShipmentId)] }),
  });
  if (res.uncertain) {
    // Pickup requests are safe to repeat; leave state unchanged.
    throw new BookingError("Shiprocket did not respond while scheduling pickup. You can safely retry.", "PICKUP_UNCERTAIN", true);
  }
  const message = providerErrorMessage(res.data, "");
  const alreadyQueued = /already/i.test(message);
  if (!res.ok && !alreadyQueued) {
    await setState(shipment.id, lease, { lastProviderError: message || `Pickup request failed (HTTP ${res.status}).` });
    throw new BookingError(message || "Pickup request failed.", "PICKUP_FAILED");
  }
  const scheduled = pickString(res.data, "response", "pickup_scheduled_date");
  const parsed = scheduled ? new Date(scheduled.replace(" ", "T") + "+05:30") : null;
  await setState(shipment.id, lease, {
    bookingState: "PICKUP_REQUESTED",
    pickupScheduledAt: parsed && !Number.isNaN(parsed.getTime()) ? parsed : null,
    pickupTokenNumber: pickString(res.data, "response", "pickup_token_number"),
    lastProviderError: null,
  });
}

/**
 * Book (or continue booking) one parcel end to end: create order → assign AWB → request pickup.
 * Safe to call repeatedly; each call resumes from the persisted state.
 */
export async function bookShipment(input: {
  shipmentId: string;
  actorId: string | null;
  weightGrams?: number;
  lengthCm?: number;
  breadthCm?: number;
  heightCm?: number;
  courierCompanyId?: number;
}): Promise<BookingResult> {
  if (!isShiprocketConfigured()) {
    return { ok: false, bookingState: null, message: "Shiprocket is not configured. Add SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD (API user) to the server environment." };
  }
  const lease = await acquireLease(input.shipmentId);
  if (!lease) {
    return { ok: false, bookingState: null, message: "This parcel is already being booked. Wait a minute and refresh." };
  }

  try {
    let shipment = await loadShipment(input.shipmentId);
    if (!shipment) throw new BookingError("Parcel not found.", "NOT_FOUND");
    if (shipment.order.isDemo) throw new BookingError("Demo orders are never booked with a real courier.", "DEMO_ORDER");
    if (!BOOKABLE_ORDER_STATUSES.has(shipment.order.status)) {
      throw new BookingError(`Orders in ${shipment.order.status} cannot be booked. Confirm the order first.`, "ORDER_NOT_BOOKABLE");
    }
    if (shipment.status !== "CREATED") throw new BookingError("This parcel has already left the pickup location.", "ALREADY_DISPATCHED");
    if (shipment.bookingState === "CANCELLED") throw new BookingError("This booking was cancelled. Use “Rebook” to start a new booking.", "CANCELLED");
    if (!shipment.bookingState && shipment.trackingNumber) {
      throw new BookingError("This parcel was dispatched manually with an AWB. Automated booking is disabled for it.", "MANUAL_DISPATCH");
    }

    const productWeight = shipment.items.reduce((sum, item) => sum + item.quantity * (item.orderItem.product.weightGrams || 400), 0);
    const defaults = configDimensions();
    const dims: ParcelDimensions = {
      weightGrams: input.weightGrams ?? shipment.weightGrams ?? Math.max(50, productWeight),
      lengthCm: input.lengthCm ?? shipment.lengthCm ?? defaults.lengthCm,
      breadthCm: input.breadthCm ?? shipment.breadthCm ?? defaults.breadthCm,
      heightCm: input.heightCm ?? shipment.heightCm ?? defaults.heightCm,
    };

    // Resume the state machine. Bounded loop: at most one pass per step.
    for (let guard = 0; guard < 6; guard += 1) {
      shipment = (await loadShipment(input.shipmentId))!;
      const state = shipment.bookingState as BookingState | null;
      await renewLease(shipment.id, lease);
      if (state === null || state === "FAILED") {
        if (state === "FAILED" && shipment.channelOrderId) {
          // Never start a new generation if the old one exists at Shiprocket.
          const existing = await findProviderOrder(shipment.channelOrderId);
          if (existing) {
            await stepReconcile(shipment, lease);
            continue;
          }
          await setState(shipment.id, lease, { channelOrderId: null, parcelValue: null });
        }
        shipment = (await loadShipment(input.shipmentId))!;
        await stepCreateOrder(shipment, dims, lease);
      } else if (state === "ORDER_PENDING" || state === "UNCERTAIN") {
        await stepReconcile(shipment, lease);
      } else if (state === "ORDER_CREATED") {
        await stepAssignAwb(shipment, lease, input.courierCompanyId);
      } else if (state === "AWB_ASSIGNED") {
        await stepRequestPickup(shipment, lease);
      } else {
        break; // PICKUP_REQUESTED / MANIFESTED: booking complete.
      }
    }

    const final = (await loadShipment(input.shipmentId))!;
    await audit(input.actorId, "SHIPROCKET_BOOKED", final.id, {
      bookingState: final.bookingState,
      providerOrderId: final.providerOrderId,
      providerShipmentId: final.externalShipmentId,
      awb: final.trackingNumber,
      courier: final.courier,
    });
    return {
      ok: true,
      bookingState: final.bookingState,
      awb: final.trackingNumber,
      courier: final.courier,
      message: `Booked with ${final.courier ?? "courier"}. AWB ${final.trackingNumber}. Pickup requested; the parcel is marked picked up only when the courier confirms it.`,
    };
  } catch (error) {
    const message = error instanceof BookingError ? error.message : "Unexpected error while booking. Nothing was marked shipped.";
    if (!(error instanceof BookingError)) console.error("Shiprocket booking error:", error);
    const current = await db.shipment.findUnique({ where: { id: input.shipmentId }, select: { bookingState: true } });
    await audit(input.actorId, "SHIPROCKET_BOOKING_ERROR", input.shipmentId, {
      code: error instanceof BookingError ? error.code : "UNEXPECTED",
      message,
      bookingState: current?.bookingState ?? null,
    }).catch(() => undefined);
    return { ok: false, bookingState: current?.bookingState ?? null, message };
  } finally {
    await releaseLease(input.shipmentId, lease);
  }
}

/** Fetch the shipping label PDF URL for a booked parcel. */
export async function generateLabel(shipmentId: string, actorId: string | null): Promise<BookingResult & { url?: string }> {
  const shipment = await db.shipment.findUnique({ where: { id: shipmentId } });
  if (!shipment?.externalShipmentId || !shipment.trackingNumber) {
    return { ok: false, bookingState: shipment?.bookingState ?? null, message: "Assign an AWB before generating a label." };
  }
  const res = await shiprocketRaw("/courier/generate/label", {
    method: "POST",
    body: JSON.stringify({ shipment_id: [Number(shipment.externalShipmentId)] }),
  });
  const url = pickString(res.data, "label_url");
  if (!res.ok || !url) {
    return { ok: false, bookingState: shipment.bookingState, message: providerErrorMessage(res.data, "Label is not available yet. Try again in a minute.") };
  }
  await db.shipment.update({ where: { id: shipmentId }, data: { labelUrl: url } });
  await audit(actorId, "SHIPROCKET_LABEL", shipmentId, { labelUrl: url });
  try {
    await queueSellerLabelEmail(shipmentId);
  } catch (error) {
    // The label is already saved. A failed email queue must not make the label look failed.
    console.error("SELLER_LABEL_EMAIL_QUEUE_FAILED", shipmentId, error);
  }
  return { ok: true, bookingState: shipment.bookingState, message: "Label ready.", url };
}

/**
 * Tells the seller that their parcel's label is ready. The email links to the seller's Orders page,
 * not to the courier PDF, so the seller downloads it while signed in. One email per parcel.
 */
async function queueSellerLabelEmail(shipmentId: string) {
  const shipment = await db.shipment.findUnique({
    where: { id: shipmentId },
    select: { id: true, orderId: true, sellerId: true, order: { select: { orderNumber: true } }, seller: { select: { email: true, businessName: true, name: true } } },
  });
  if (!shipment?.sellerId || !shipment.seller?.email) return;
  const orderNumber = shipment.order.orderNumber;
  const appUrl = (process.env.APP_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");
  const link = `${appUrl}/seller/orders?order=${encodeURIComponent(orderNumber)}`;
  const greeting = shipment.seller.businessName || shipment.seller.name || "Seller";
  await db.notification.createMany({
    data: [{
      audience: "SELLER",
      channel: "EMAIL",
      type: "SELLER_LABEL_READY",
      title: `Shipping label ready for order ${orderNumber}`,
      body: `Hello ${greeting},\n\nThe shipping label for order ${orderNumber} is ready. Sign in and download it from your Orders page:\n${link}\n\nPack the parcel, then mark it Ready to ship. JEEVA arranges the courier pickup.`,
      recipient: shipment.seller.email,
      status: "PENDING",
      dedupeKey: `seller-label-${shipment.id}-email`,
      data: { shipmentId: shipment.id, sellerId: shipment.sellerId, orderNumber },
    }],
    skipDuplicates: true,
  });
}

/** Generate (or fetch the existing) manifest for a parcel whose pickup is requested. */
export async function generateManifest(shipmentId: string, actorId: string | null): Promise<BookingResult & { url?: string }> {
  const shipment = await db.shipment.findUnique({ where: { id: shipmentId } });
  if (!shipment?.externalShipmentId || !shipment.providerOrderId) {
    return { ok: false, bookingState: shipment?.bookingState ?? null, message: "Book the parcel and request pickup first." };
  }
  if (shipment.manifestUrl) return { ok: true, bookingState: shipment.bookingState, message: "Manifest ready.", url: shipment.manifestUrl };

  let res = await shiprocketRaw("/manifests/generate", {
    method: "POST",
    body: JSON.stringify({ shipment_id: [Number(shipment.externalShipmentId)] }),
  });
  let url = pickString(res.data, "manifest_url");
  if (!url) {
    // Already generated: print the existing manifest instead.
    res = await shiprocketRaw("/manifests/print", {
      method: "POST",
      body: JSON.stringify({ order_ids: [Number(shipment.providerOrderId)] }),
    });
    url = pickString(res.data, "manifest_url");
  }
  if (!url) {
    return { ok: false, bookingState: shipment.bookingState, message: providerErrorMessage(res.data, "Manifest is not available yet. Request pickup first.") };
  }
  await db.shipment.update({
    where: { id: shipmentId },
    data: { manifestUrl: url, ...(shipment.bookingState === "PICKUP_REQUESTED" ? { bookingState: "MANIFESTED" } : {}) },
  });
  await audit(actorId, "SHIPROCKET_MANIFEST", shipmentId, { manifestUrl: url });
  return { ok: true, bookingState: "MANIFESTED", message: "Manifest ready.", url };
}

/**
 * Cancel a Shiprocket booking before courier pickup. Clears AWB so the parcel
 * can be rebooked or dispatched manually. Provider-confirmed only.
 */
export async function cancelBooking(shipmentId: string, actorId: string | null, reason: string): Promise<BookingResult> {
  const lease = await acquireLease(shipmentId);
  if (!lease) return { ok: false, bookingState: null, message: "This parcel is being booked right now. Wait a minute and try again." };
  try {
    const shipment = await db.shipment.findUnique({ where: { id: shipmentId } });
    if (!shipment) return { ok: false, bookingState: null, message: "Parcel not found." };
    if (shipment.status !== "CREATED") {
      return { ok: false, bookingState: shipment.bookingState, message: "The courier already has this parcel. Use the RTO/return workflow instead of cancelling." };
    }
    if (!shipment.providerOrderId) {
      return { ok: false, bookingState: shipment.bookingState, message: "There is no Shiprocket booking to cancel." };
    }
    const res = await shiprocketRaw("/orders/cancel", {
      method: "POST",
      body: JSON.stringify({ ids: [Number(shipment.providerOrderId)] }),
    });
    if (!res.ok) {
      return {
        ok: false,
        bookingState: shipment.bookingState,
        message: res.uncertain
          ? "Shiprocket did not respond. The booking may or may not be cancelled; check the Shiprocket panel, then retry."
          : providerErrorMessage(res.data, "Shiprocket refused the cancellation."),
      };
    }
    const outcome = await db.$transaction(async (tx) => {
      // Conditional: if a pickup scan arrived meanwhile, keep the AWB so tracking continues.
      const changed = await tx.shipment.updateMany({
        where: { id: shipmentId, status: "CREATED", bookingLeaseToken: lease },
        data: {
          bookingState: "CANCELLED",
          cancelledAt: new Date(),
          trackingNumber: null,
          trackingUrl: null,
          courier: null,
          courierCompanyId: null,
          labelUrl: null,
          manifestUrl: null,
          pickupScheduledAt: null,
          pickupTokenNumber: null,
          lastProviderError: null,
        },
      });
      if (changed.count !== 1) {
        await tx.shipment.updateMany({
          where: { id: shipmentId },
          data: { lastProviderError: "Shiprocket accepted a cancellation, but the courier had already scanned this parcel. Check the Shiprocket panel." },
        });
        return false;
      }
      await tx.shipmentEvent.create({
        data: {
          shipmentId,
          status: "CREATED",
          note: `Shiprocket booking ${shipment.providerOrderId} (AWB ${shipment.trackingNumber ?? "none"}) cancelled: ${reason}`.slice(0, 500),
          occurredAt: new Date(),
          source: "admin",
        },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: "SHIPROCKET_BOOKING_CANCELLED",
          entity: "Shipment",
          entityId: shipmentId,
          before: { providerOrderId: shipment.providerOrderId, awb: shipment.trackingNumber, courier: shipment.courier },
          after: { bookingState: "CANCELLED", reason },
        },
      });
      return true;
    });
    return outcome
      ? { ok: true, bookingState: "CANCELLED", message: "Shiprocket booking cancelled. You can rebook this parcel." }
      : { ok: false, bookingState: shipment.bookingState, message: "The courier scanned this parcel before the cancellation completed. Tracking was kept; check the Shiprocket panel." };
  } finally {
    await releaseLease(shipmentId, lease);
  }
}

/** Reset a cancelled booking so it can be booked again (new channel order id generation). */
export async function resetCancelledBooking(shipmentId: string, actorId: string | null): Promise<BookingResult> {
  const changed = await db.shipment.updateMany({
    where: { id: shipmentId, bookingState: "CANCELLED", status: "CREATED" },
    data: { bookingState: null, channelOrderId: null, providerOrderId: null, externalShipmentId: null, parcelValue: null, bookingLockedUntil: null, bookingLeaseToken: null },
  });
  if (changed.count !== 1) return { ok: false, bookingState: null, message: "Only cancelled, not-yet-picked-up parcels can be rebooked." };
  await audit(actorId, "SHIPROCKET_REBOOK_RESET", shipmentId, {});
  return { ok: true, bookingState: null, message: "Ready to rebook." };
}

export { BookingError };
