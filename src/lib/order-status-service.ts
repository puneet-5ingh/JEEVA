import type { OrderStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { releaseCouponUse } from "@/lib/coupon-service";
import { queueCustomerWhatsAppNotification } from "@/lib/order-notifications";
import { transitions } from "@/lib/order-status-transitions";
import { hasStockHolds, releaseOrderStock } from "@/lib/inventory/stock-engine";
import { openSellersForOrder } from "@/lib/seller-orders";

/**
 * Single place where an order's status changes. Both the admin status route and
 * the order-automation engine call this, so stock restore, coupon release,
 * history, audit and customer notifications always behave the same way.
 */

export type OrderStatusActor = { id: string; isOwner: boolean };
export type OrderStatusResult = { orderNumber: string; previousStatus: OrderStatus; status: OrderStatus; restoredItems: number };

export async function applyOrderStatusChange(input: {
  orderId: string;
  nextStatus: OrderStatus;
  note: string | null;
  actor: OrderStatusActor;
  ip: string | null;
  source: "admin" | "automation";
}): Promise<OrderStatusResult> {
  const id = input.orderId;
  const nextStatus = input.nextStatus;
  const note = input.note;
  const owner = input.actor;
  return db.$transaction(async (tx) => {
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

      // A prepaid order is confirmed only by verified gateway capture (it also
      // deducts stock and creates parcels). Never by hand while unpaid, e.g.
      // while the payment still awaits gateway verification.
      const onlinePayments = order.payments.filter((payment) => payment.provider === "RAZORPAY");
      if (nextStatus === "CONFIRMED" && onlinePayments.length > 0 && !onlinePayments.some((payment) => payment.status === "CAPTURED")) {
        throw new Error("ONLINE_PAYMENT_NOT_CAPTURED");
      }

      // Cancelling restores stock and affects money: owner only.
      if (nextStatus === "CANCELLED" && !owner.isOwner) {
        throw new Error("OWNER_ONLY_CANCEL");
      }

      if (nextStatus === "CANCELLED") {
        await cancelOrderInTransaction(tx, order, { actorId: owner.id, note });
      } else {
        const changed = await tx.order.updateMany({
          where: { id: order.id, status: order.status },
          data: { status: nextStatus },
        });
        if (changed.count !== 1) throw new Error("ORDER_CHANGED");
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          status: nextStatus,
          note: note ?? `Order status updated to ${nextStatus}.`,
          actorId: owner.id,
          source: input.source,
        },
      });

      // Sellers only see an order once it is confirmed. Repeat-safe (skipDuplicates + dedupe keys).
      if (nextStatus === "CONFIRMED") {
        await openSellersForOrder(tx, { orderId: order.id, orderNumber: order.orderNumber });
      }

      await tx.auditLog.create({
        data: {
          actorId: owner.id,
          action: "ORDER_STATUS_UPDATED",
          entity: "Order",
          entityId: order.id,
          before: { status: order.status },
          after: { status: nextStatus, note },
          ip: input.ip,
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

      await queueCustomerWhatsAppNotification(tx, { userId: order.userId, phone: order.phone, type: nextStatus === "CANCELLED" ? "ORDER_CANCELLED" : nextStatus === "CONFIRMED" ? "ORDER_CONFIRMED" : "ORDER_STATUS_UPDATED", title: "Your JEEVA order has been updated", body: "Order " + order.orderNumber + " status: " + nextStatus.replaceAll("_", " ") + ".", dedupeKey: "order-status-" + order.id + "-" + nextStatus, data: { orderId: order.id, orderNumber: order.orderNumber, status: nextStatus, customerName: (((order.shippingAddress as { name?: unknown } | null)?.name as string | undefined) || "").trim().split(" ")[0] || "Customer" } });
      return {
        orderNumber: order.orderNumber,
        previousStatus: order.status,
        status: nextStatus,
        restoredItems: nextStatus === "CANCELLED" && order.payments.some((payment) => payment.provider === "COD" || ["CAPTURED", "COD_COLLECTED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.status)) ? order.items.length : 0,
      };
  });
}

/**
 * The only place an order is cancelled. Admin (applyOrderStatusChange) and the
 * customer cancel action both call it, so the refund guard, the conditional
 * status update, coupon release and stock release behave identically.
 * Run inside a transaction with `order` loaded with items and payments.
 * Callers add their own history, audit and notifications.
 */
export async function cancelOrderInTransaction(
  tx: Prisma.TransactionClient,
  order: {
    id: string;
    status: OrderStatus;
    items: { variantId: string; quantity: number }[];
    payments: { provider: string; status: string }[];
  },
  input: { actorId: string; note: string | null },
): Promise<void> {
  // Captured money must go through the audited refund workflow.
  const hasProtectedPayment = order.payments.some(
    (payment) =>
      payment.status === "CAPTURED" ||
      payment.status === "PARTIALLY_REFUNDED" ||
      payment.status === "COD_COLLECTED",
  );
  if (hasProtectedPayment) throw new Error("REFUND_REQUIRED");

  // Only one concurrent cancellation can win this conditional update.
  const changed = await tx.order.updateMany({
    where: { id: order.id, status: order.status },
    data: { status: "CANCELLED", cancelReason: input.note },
  });
  if (changed.count !== 1) throw new Error("ORDER_CHANGED");

  // Keep each seller's sub-order in step with a cancelled parent order.
  await tx.sellerSubOrder.updateMany({
    where: { orderId: order.id, cancelledAt: null },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });

  // A parcel that was never booked with the courier has nothing to cancel there; close it with the order.
  // Booked parcels (with a courier order or AWB) stay open until the owner cancels the booking.
  await tx.shipment.updateMany({
    where: { orderId: order.id, status: "CREATED", providerOrderId: null, trackingNumber: null },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });

  await releaseCouponUse(tx, order.id);

  // Restore only stock that was actually reserved for this order.
  const stockWasReserved = order.payments.some(
    (payment) =>
      payment.provider === "COD" ||
      ["CAPTURED", "COD_COLLECTED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.status),
  );
  if (stockWasReserved || (await hasStockHolds(tx, order.id))) {
    await releaseOrderStock(tx, {
      orderId: order.id,
      items: order.items.map((item) => ({ variantId: item.variantId, quantity: item.quantity })),
      actorId: input.actorId,
    });
  }
}
