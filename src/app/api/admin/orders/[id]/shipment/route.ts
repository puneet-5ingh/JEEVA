import { NextRequest, NextResponse } from "next/server";
import { queueCustomerWhatsAppNotification } from "@/lib/order-notifications";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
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
      if (order.status !== "PACKING") {
        throw new Error("ORDER_NOT_READY");
      }

      // Checkout creates a CREATED placeholder shipment for every order.
      // Reuse that row on first dispatch; treating it as an active dispatched
      // shipment would otherwise block every order from being shipped.
      const activeShipment = order.shipments.find(
        (shipment) =>
          shipment.status !== "FAILED" &&
          shipment.status !== "RETURNED_TO_SENDER",
      );
      const reusablePlaceholder =
        activeShipment?.status === "CREATED" &&
        !activeShipment.courier &&
        !activeShipment.trackingNumber;

      if (activeShipment && !reusablePlaceholder) {
        throw new Error("SHIPMENT_EXISTS");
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

      const shipment = reusablePlaceholder
        ? await tx.shipment.update({
            where: { id: activeShipment.id },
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
          })
        : await tx.shipment.create({
            data: {
              orderId: order.id,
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

      const changed = await tx.order.updateMany({
        where: {
          id: order.id,
          status: "PACKING",
        },
        data: {
          status: "SHIPPED",
          ...(eta ? { estimatedDeliveryAt: eta } : {}),
        },
      });

      if (changed.count !== 1) {
        throw new Error("ORDER_CHANGED");
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: "SHIPPED",
          note: input.note || `Dispatched through ${input.courier}. Tracking: ${input.trackingNumber}`,
          actorId: owner.id,
          source: "admin",
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: owner.id,
          action: "SHIPMENT_DISPATCHED",
          entity: "Shipment",
          entityId: shipment.id,
          before: { orderStatus: "PACKING" },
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

      await queueCustomerWhatsAppNotification(tx, { userId: order.userId, phone: order.phone, type: "ORDER_SHIPPED", title: "Your JEEVA order has been dispatched", body: "Order " + order.orderNumber + " has been handed over to " + input.courier + ". Tracking number: " + input.trackingNumber + ".", dedupeKey: "shipment-dispatched-" + shipment.id, data: { orderId: order.id, orderNumber: order.orderNumber, shipmentId: shipment.id, courier: input.courier, trackingNumber: input.trackingNumber } });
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
      SHIPMENT_EXISTS: { message: "An active shipment already exists for this order.", status: 409 },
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