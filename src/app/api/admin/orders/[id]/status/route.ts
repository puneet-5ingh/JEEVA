import { NextRequest, NextResponse } from "next/server";
import { releaseCouponUse } from "@/lib/coupon-service";
import { queueCustomerWhatsAppNotification } from "@/lib/order-notifications";
import { z } from "zod";
import type { OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdminPermission } from "@/lib/admin-guard";

export const runtime = "nodejs";

const statusSchema = z.object({
  status: z.enum([
    "ORDER_PLACED",
    "PENDING_CONFIRMATION",
    "CONFIRMED",
    "PROCESSING",
    "PACKING",
    "SHIPPED",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
    "RETURN_REQUESTED",
    "RETURNED",
    "REFUNDED",
  ]),
  note: z.string().trim().max(500).optional(),
});

const transitions: Record<string, string[]> = {
  ORDER_PLACED: ["PENDING_CONFIRMATION", "CONFIRMED", "CANCELLED"],
  PENDING_CONFIRMATION: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["PACKING", "CANCELLED"],
  PACKING: ["CANCELLED"],
  // Parcel dispatch/delivery is controlled by shipment workflows, not this
  // order-level shortcut endpoint.
  SHIPPED: [],
  OUT_FOR_DELIVERY: [],
  DELIVERED: [],
  // Returns/refunds have dedicated inspection and payment reconciliation flows.
  RETURN_REQUESTED: [],
  RETURNED: [],
  CANCELLED: [],
  REFUNDED: [],
};

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await requireAdminPermission("orders:update");
  if (guard.error) return guard.error;
  const owner = guard.actor;

  // Same-origin protection for browser mutations.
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

  const parsed = statusSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return fail(
      parsed.error.issues[0]?.message ?? "Invalid status update.",
      400,
    );
  }

  const { id } = await context.params;
  const nextStatus = parsed.data.status as OrderStatus;
  const note = parsed.data.note || null;

  try {
    const result = await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id },
        include: {
          items: true,
          payments: true,
        },
      });

      if (!order) {
        throw new Error("ORDER_NOT_FOUND");
      }

      if (order.isDemo) {
        throw new Error("DEMO_ORDER");
      }

      if (!transitions[order.status]?.includes(nextStatus)) {
        throw new Error("INVALID_TRANSITION");
      }

      // Cancelling restores stock and affects money: owner only.
      if (nextStatus === "CANCELLED" && !owner.isOwner) {
        throw new Error("OWNER_ONLY_CANCEL");
      }

      if (nextStatus === "CANCELLED") {
        // A captured prepaid payment requires a real refund workflow.
        const hasProtectedPayment = order.payments.some(
          (payment) =>
            payment.status === "CAPTURED" ||
            payment.status === "PARTIALLY_REFUNDED" ||
            payment.status === "COD_COLLECTED",
        );

        if (hasProtectedPayment) {
          throw new Error("REFUND_REQUIRED");
        }

        // Only one concurrent cancellation can win this conditional update.
        const changed = await tx.order.updateMany({
          where: {
            id: order.id,
            status: order.status,
          },
          data: {
            status: nextStatus,
            cancelReason: note,
          },
        });

        if (changed.count !== 1) {
          throw new Error("ORDER_CHANGED");
        }

        // A cancelled order gives its coupon use back.
        await releaseCouponUse(tx, order.id);

        // Restore only stock that this payment path actually reserved.
        // Razorpay orders still in CREATED/PROCESSING have not deducted stock.
        const stockWasReserved = order.payments.some(
          (payment) =>
            payment.provider === "COD" ||
            ["CAPTURED", "COD_COLLECTED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.status),
        );
        if (stockWasReserved) {
          for (const item of order.items) {
            await tx.productVariant.update({
              where: { id: item.variantId },
              data: { stock: { increment: item.quantity } },
            });

            await tx.inventoryMovement.create({
              data: {
                variantId: item.variantId,
                delta: item.quantity,
                reason: "ORDER_CANCELLED",
                orderId: order.id,
                actorId: owner.id,
              },
            });
          }
        }
      } else {
        const changed = await tx.order.updateMany({
          where: {
            id: order.id,
            status: order.status,
          },
          data: { status: nextStatus },
        });

        if (changed.count !== 1) {
          throw new Error("ORDER_CHANGED");
        }
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: nextStatus,
          note: note ?? `Order status updated to ${nextStatus}.`,
          actorId: owner.id,
          source: "admin",
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: owner.id,
          action: "ORDER_STATUS_UPDATED",
          entity: "Order",
          entityId: order.id,
          before: { status: order.status },
          after: { status: nextStatus, note },
          ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
        },
      });

      // This creates a queued notification record, not a claim of delivery.
      await tx.notification.create({
        data: {
          audience: "USER",
          userId: order.userId,
          channel: "EMAIL",
          type: nextStatus === "CANCELLED"
            ? "ORDER_CANCELLED"
            : "ORDER_STATUS_UPDATED",
          title: nextStatus === "CANCELLED"
            ? "Your JEEVA order has been cancelled"
            : "Your JEEVA order has been updated",
          body: `Order ${order.orderNumber} status: ${nextStatus.replaceAll("_", " ")}.`,
          recipient: order.email,
          status: "PENDING",
          dedupeKey: `order-status-${order.id}-${nextStatus}`,
          data: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            status: nextStatus,
          },
        },
      });

      await queueCustomerWhatsAppNotification(tx, { userId: order.userId, phone: order.phone, type: nextStatus === "CANCELLED" ? "ORDER_CANCELLED" : "ORDER_STATUS_UPDATED", title: "Your JEEVA order has been updated", body: "Order " + order.orderNumber + " status: " + nextStatus.replaceAll("_", " ") + ".", dedupeKey: "order-status-" + order.id + "-" + nextStatus, data: { orderId: order.id, orderNumber: order.orderNumber, status: nextStatus } });
      return {
        orderNumber: order.orderNumber,
        previousStatus: order.status,
        status: nextStatus,
        restoredItems: nextStatus === "CANCELLED" && order.payments.some((payment) => payment.provider === "COD" || ["CAPTURED", "COD_COLLECTED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.status)) ? order.items.length : 0,
      };
    });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";

    const errors: Record<string, { message: string; status: number }> = {
      ORDER_NOT_FOUND: {
        message: "Order not found.",
        status: 404,
      },
      DEMO_ORDER: {
        message: "Demo orders are read-only.",
        status: 409,
      },
      INVALID_TRANSITION: {
        message: "This order status transition is not allowed.",
        status: 409,
      },
      OWNER_ONLY_CANCEL: {
        message: "Only the owner can cancel orders.",
        status: 403,
      },
      REFUND_REQUIRED: {
        message: "This order has a captured payment or collected COD payment. Complete the appropriate refund workflow before cancellation.",
        status: 409,
      },
      ORDER_CHANGED: {
        message: "The order changed during this request. Refresh and try again.",
        status: 409,
      },
    };

    const known = errors[reason];

    if (!known) {
      console.error("Admin order status update error:", error);
    }

    return fail(
      known?.message ?? "Unable to update order status.",
      known?.status ?? 500,
    );
  }
}