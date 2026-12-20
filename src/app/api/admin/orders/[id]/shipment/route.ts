import { NextRequest, NextResponse } from "next/server";
import { queueCustomerWhatsAppNotification } from "@/lib/order-notifications";
import { z } from "zod";
import { db } from "@/lib/db";
import { consumeForShipment } from "@/lib/inventory/stock-engine";
import { requireAdminPermission } from "@/lib/admin-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  shipmentId: z.string().min(1).max(100),
  courier: z.string().trim().min(2).max(80),
  trackingNumber: z.string().trim().min(3).max(100),
  trackingUrl: z.preprocess(
    (value) => value === "" ? undefined : value,
    z.string().trim().url().max(2048).refine(
      (value) => {
        try {
          return new URL(value).protocol === "https:";
        } catch {
          return false;
        }
      },
      "Tracking URL must use HTTPS.",
    ).optional(),
  ),
  estimatedDeliveryAt: z.string().datetime().optional(),
  note: z.string().trim().max(500).optional(),
});

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdminPermission("shipping:manage");
  if (guard.error) return guard.error;
  const owner = guard.actor;

  const origin = request.headers.get("origin");
  const appUrl = process.env.APP_URL;

  if (!origin || !appUrl) {
    return fail("Request origin could not be verified.", 403);
  }

  try {
    if (new URL(origin).origin !== new URL(appUrl).origin) {
      return fail("Cross-origin request rejected.", 403);
    }
  } catch {
    return fail("Invalid request origin.", 403);
  }

  const parsed = schema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Invalid shipment details.",
      400,
    );
  }

  const { id } = await context.params;
  const input = parsed.data;
  const eta = input.estimatedDeliveryAt
    ? new Date(input.estimatedDeliveryAt)
    : null;

  try {
    const result = await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: { shipments: true },
      });

      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (order.isDemo) throw new Error("DEMO_ORDER");
      if (order.status !== "PACKING" && order.status !== "SHIPPED") {
        throw new Error("ORDER_NOT_READY");
      }

      const targetShipment = order.shipments.find(
        (shipment) => shipment.id === input.shipmentId,
      );

      if (!targetShipment) throw new Error("SHIPMENT_NOT_FOUND");
      if (
        targetShipment.status !== "CREATED" ||
        targetShipment.courier ||
        targetShipment.trackingNumber ||
        // A Shiprocket booking exists or is in flight: manual dispatch would
        // create a second, conflicting courier record.
        (targetShipment.bookingState && targetShipment.bookingState !== "CANCELLED")
      ) {
        throw new Error("SHIPMENT_ALREADY_DISPATCHED");
      }

      const now = new Date();
      const shipmentData = {
        courier: input.courier,
        trackingNumber: input.trackingNumber,
        trackingUrl: input.trackingUrl ?? null,
        status: "PICKED_UP" as const,
        shippedAt: now,
        estimatedDeliveryAt: eta,
      };

      const shipment = await tx.shipment.update({
        where: { id: targetShipment.id },
        data: {
          ...shipmentData,
          events: {
            create: {
              status: "PICKED_UP",
              note: input.note || "Parcel handed over to courier.",
              occurredAt: now,
              source: "admin",
            },
          },
        },
      });

      const parcelLines = await tx.shipmentItem.findMany({
        where: { shipmentId: targetShipment.id },
        select: { quantity: true, orderItem: { select: { variantId: true } } },
      });
      await consumeForShipment(tx, {
        orderId: order.id,
        shipmentId: targetShipment.id,
        items: parcelLines.map((line) => ({ variantId: line.orderItem.variantId, quantity: line.quantity })),
        actorId: owner.id,
      });

      if (order.status === "PACKING") {
        const changed = await tx.order.updateMany({
          where: { id: order.id, status: "PACKING" },
          data: {
            status: "SHIPPED",
            ...(eta ? { estimatedDeliveryAt: eta } : {}),
          },
        });

        if (changed.count !== 1) throw new Error("ORDER_CHANGED");

        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            status: "SHIPPED",
            note: "First parcel dispatched. Remaining parcels may be dispatched separately.",
            actorId: owner.id,
            source: "admin",
          },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: owner.id,
          action: "SHIPMENT_DISPATCHED",
          entity: "Shipment",
          entityId: shipment.id,
          before: { orderStatus: order.status },
          after: {
            orderStatus: "SHIPPED",
            courier: input.courier,
            trackingNumber: input.trackingNumber,
            estimatedDeliveryAt: eta?.toISOString() ?? null,
          },
          ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
        },
      });

      await tx.notification.create({
        data: {
          audience: "USER",
          userId: order.userId,
          channel: "EMAIL",
          type: "ORDER_SHIPPED",
          title: "Your JEEVA order has been dispatched",
          body: `Order ${order.orderNumber} has been handed over to ${input.courier}. Tracking number: ${input.trackingNumber}.`,
          recipient: order.email,
          status: "PENDING",
          dedupeKey: `shipment-dispatched-${shipment.id}`,
          data: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            shipmentId: shipment.id,
            courier: input.courier,
            trackingNumber: input.trackingNumber,
          },
        },
      });

      await queueCustomerWhatsAppNotification(tx, { userId: order.userId, phone: order.phone, type: "ORDER_SHIPPED", title: "Your JEEVA order has been dispatched", body: "Order " + order.orderNumber + " has been handed over to " + input.courier + ". Tracking number: " + input.trackingNumber + ".", dedupeKey: "shipment-dispatched-" + shipment.id, data: { orderId: order.id, orderNumber: order.orderNumber, shipmentId: shipment.id, courier: input.courier, trackingNumber: input.trackingNumber, customerName: (((order.shippingAddress as { name?: unknown } | null)?.name as string | undefined) || "").trim().split(" ")[0] || "Customer" } });
      return {
        orderNumber: order.orderNumber,
        shipmentId: shipment.id,
        status: "SHIPPED",
        shipmentStatus: "PICKED_UP",
      };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";

    const errors: Record<string, { message: string; status: number }> = {
      ORDER_NOT_FOUND: { message: "Order not found.", status: 404 },
      DEMO_ORDER: { message: "Demo orders cannot be dispatched.", status: 409 },
      ORDER_NOT_READY: { message: "Only orders in PACKING can be dispatched.", status: 409 },
      SHIPMENT_NOT_FOUND: { message: "Parcel not found for this order.", status: 404 },
      SHIPMENT_ALREADY_DISPATCHED: { message: "This parcel has already been dispatched.", status: 409 },
      ORDER_CHANGED: { message: "The order changed during dispatch. Refresh and try again.", status: 409 },
    };

    if (reason.includes("Unique constraint")) {
      return fail("This tracking number is already assigned to another shipment.", 409);
    }

    const known = errors[reason];

    if (!known) {
      console.error("Admin shipment dispatch error:", error);
    }

    return fail(
      known?.message ?? "Unable to dispatch this order.",
      known?.status ?? 500,
    );
  }
}