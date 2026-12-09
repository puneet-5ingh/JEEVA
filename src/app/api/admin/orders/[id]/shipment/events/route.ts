import { NextRequest, NextResponse } from "next/server";
import { queueCustomerWhatsAppNotification } from "@/lib/order-notifications";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  shipmentId: z.string().min(1).max(100),
  status: z.enum([
    "IN_TRANSIT",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "FAILED",
    "RETURNED_TO_SENDER",
  ]),
  location: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
  confirmedByCourier: z.boolean().optional(),
}).superRefine((value, ctx) => {
  if (value.status === "DELIVERED" && value.confirmedByCourier !== true) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Confirm actual delivery with the courier before marking delivered.",
      path: ["confirmedByCourier"],
    });
  }

  if (
    (value.status === "FAILED" ||
      value.status === "RETURNED_TO_SENDER") &&
    !value.note
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "A reason is required for failed or returned shipments.",
      path: ["note"],
    });
  }
});

const transitions: Record<string, string[]> = {
  PICKED_UP: ["IN_TRANSIT", "FAILED"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "FAILED", "RETURNED_TO_SENDER"],
  OUT_FOR_DELIVERY: ["DELIVERED", "FAILED", "RETURNED_TO_SENDER"],
  FAILED: [],
};

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const owner = await getOwnerSession();

  if (!owner) {
    return fail("Owner authentication required.", 401);
  }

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
      parsed.error.issues[0]?.message ?? "Invalid shipment update.",
      400,
    );
  }

  const { id: orderId } = await context.params;
  const input = parsed.data;

  try {
    const result = await db.$transaction(async (tx) => {
      const shipment = await tx.shipment.findFirst({
        where: { id: input.shipmentId, orderId },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              email: true,
              userId: true,
              isDemo: true,
              status: true,
              phone: true,
            },
          },
        },
      });

      if (!shipment) throw new Error("SHIPMENT_NOT_FOUND");
      if (shipment.order.isDemo) throw new Error("DEMO_ORDER");

      const allowed = transitions[shipment.status] ?? [];

      if (!allowed.includes(input.status)) {
        throw new Error("INVALID_TRANSITION");
      }

      const now = new Date();

      const changed = await tx.shipment.updateMany({
        where: {
          id: shipment.id,
          status: shipment.status,
        },
        data: {
          status: input.status,
          ...(input.status === "DELIVERED"
            ? { deliveredAt: now }
            : {}),
        },
      });

      if (changed.count !== 1) {
        throw new Error("SHIPMENT_CHANGED");
      }

      await tx.shipmentEvent.create({
        data: {
          shipmentId: shipment.id,
          status: input.status,
          location: input.location || null,
          note: input.note || null,
          occurredAt: now,
          source: "admin",
        },
      });

      const allShipmentStatuses = await tx.shipment.findMany({
        where: { orderId: shipment.order.id },
        select: { id: true, status: true },
      });
      const allDelivered =
        allShipmentStatuses.length > 0 &&
        allShipmentStatuses.every((entry) => entry.status === "DELIVERED");
      const allAtLastMile =
        allShipmentStatuses.length > 0 &&
        allShipmentStatuses.every((entry) =>
          entry.status === "OUT_FOR_DELIVERY" || entry.status === "DELIVERED",
        );
      const allReturnedToSender =
        allShipmentStatuses.length > 0 &&
        allShipmentStatuses.every((entry) => entry.status === "RETURNED_TO_SENDER");

      // Aggregate only when every parcel reaches the same terminal outcome.
      // A partial RTO must not mark the complete customer order as returned.
      // Shipment events must never resurrect cancelled/refunded/terminal orders.
      const canAggregateOrderStatus =
        shipment.order.status === "SHIPPED" ||
        shipment.order.status === "OUT_FOR_DELIVERY";
      const nextOrderStatus = canAggregateOrderStatus
        ? allDelivered
          ? "DELIVERED"
          : allReturnedToSender
            ? "RETURNED"
            : allAtLastMile && shipment.order.status === "SHIPPED"
              ? "OUT_FOR_DELIVERY"
              : null
        : null;
      let orderStatusChanged = false;

      if (
        nextOrderStatus &&
        nextOrderStatus !== shipment.order.status
      ) {
        const orderChanged = await tx.order.updateMany({
          where: {
            id: shipment.order.id,
            status: shipment.order.status,
          },
          data: { status: nextOrderStatus },
        });

        if (orderChanged.count !== 1) throw new Error("ORDER_CHANGED");

        await tx.orderStatusHistory.create({
          data: {
            orderId: shipment.order.id,
            status: nextOrderStatus,
            note: nextOrderStatus === "DELIVERED"
              ? "All parcels in this order have been delivered."
              : "All remaining parcels have reached the out-for-delivery stage.",
            actorId: owner.id,
            source: "admin",
          },
        });
        orderStatusChanged = true;
      }

      await tx.auditLog.create({
        data: {
          actorId: owner.id,
          action: "SHIPMENT_STATUS_UPDATED",
          entity: "Shipment",
          entityId: shipment.id,
          before: {
            shipmentStatus: shipment.status,
            orderStatus: shipment.order.status,
          },
          after: {
            shipmentStatus: input.status,
            orderStatus: orderStatusChanged
              ? nextOrderStatus
              : shipment.order.status,
            location: input.location || null,
            note: input.note || null,
            confirmedByCourier: input.confirmedByCourier === true,
          },
          ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
        },
      });

      await tx.notification.create({
        data: {
          audience: "USER",
          userId: shipment.order.userId,
          channel: "EMAIL",
          type: "SHIPMENT_STATUS_UPDATED",
          title: "Your JEEVA shipment has an update",
          body: `Order ${shipment.order.orderNumber}: ${input.status.replaceAll("_", " ")}.${input.location ? ` Location: ${input.location}.` : ""}`,
          recipient: shipment.order.email,
          status: "PENDING",
          dedupeKey: `shipment-event-${shipment.id}-${now.getTime()}`,
          data: {
            orderId: shipment.order.id,
            orderNumber: shipment.order.orderNumber,
            shipmentId: shipment.id,
            shipmentStatus: input.status,
          },
        },
      });

      await queueCustomerWhatsAppNotification(tx, { userId: shipment.order.userId, phone: shipment.order.phone, type: "SHIPMENT_STATUS_UPDATED", title: "Your JEEVA shipment has an update", body: "Order " + shipment.order.orderNumber + ": " + input.status.replaceAll("_", " ") + ".", dedupeKey: "shipment-event-" + shipment.id + "-" + input.status + "-" + now.getTime(), data: { orderId: shipment.order.id, orderNumber: shipment.order.orderNumber, shipmentId: shipment.id, shipmentStatus: input.status } });
      return {
        success: true,
        orderNumber: shipment.order.orderNumber,
        shipmentId: shipment.id,
        shipmentStatus: input.status,
        orderStatusChanged,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";

    const errors: Record<string, { message: string; status: number }> = {
      SHIPMENT_NOT_FOUND: {
        message: "Shipment not found.",
        status: 404,
      },
      DEMO_ORDER: {
        message: "Demo orders cannot receive shipment updates.",
        status: 409,
      },
      INVALID_TRANSITION: {
        message: "This shipment status transition is not allowed.",
        status: 409,
      },
      ORDER_STATUS_MISMATCH: {
        message: "The order status does not permit this shipment update.",
        status: 409,
      },
      SHIPMENT_CHANGED: {
        message: "The shipment changed. Refresh and try again.",
        status: 409,
      },
      ORDER_CHANGED: {
        message: "The order changed. Refresh and try again.",
        status: 409,
      },
    };

    const known = errors[reason];

    if (!known) {
      console.error("Shipment event update error:", error);
    }

    return fail(
      known?.message ?? "Unable to update shipment status.",
      known?.status ?? 500,
    );
  }
}



