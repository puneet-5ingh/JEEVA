import type { OrderStatus, ReturnStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { SLA_MIN_LIMIT_HOURS, evaluateSla, rulesFor, type SlaRule, type SlaSubject } from "@/lib/sla/policy";

export const ORDER_SLA_STATUSES: OrderStatus[] = ["ORDER_PLACED", "PENDING_CONFIRMATION", "CONFIRMED", "PROCESSING", "EXCEPTION", "ON_HOLD"];
export const RETURN_SLA_STATUSES: ReturnStatus[] = ["REQUESTED", "RECEIVED"];

export type SlaBreach = {
  rule: SlaRule;
  subject: SlaSubject;
  entityId: string;
  orderId: string;
  orderNumber: string;
  status: string;
  enteredAt: Date;
  hoursOver: number;
  /** Seller sub-order breaches only: who to alert besides the owner. */
  sellerName?: string;
  sellerId?: string;
};

/**
 * Finds every order and return currently past a rule's limit. Read-only: the cron
 * queues alerts from this result, and the dashboard shows it directly.
 */
export async function detectSlaBreaches(now: Date) {
  const breaches: SlaBreach[] = [];
  const cutoff = new Date(now.getTime() - SLA_MIN_LIMIT_HOURS * 3_600_000);

  // Orders: the latest history row shows when the current status began. Placed time is the fallback.
  const orders = await db.order.findMany({
    where: { isDemo: false, status: { in: ORDER_SLA_STATUSES }, placedAt: { lt: cutoff } },
    select: {
      id: true, orderNumber: true, status: true, placedAt: true,
      history: { orderBy: { createdAt: "desc" }, take: 1, select: { status: true, createdAt: true } },
    },
    orderBy: { placedAt: "asc" },
    take: 500,
  });
  for (const order of orders) {
    const latest = order.history[0];
    const enteredAt = latest && latest.status === order.status ? latest.createdAt : order.placedAt;
    for (const rule of rulesFor("ORDER", order.status)) {
      const result = evaluateSla(rule, { status: order.status, enteredAt, now });
      if (result) breaches.push({ rule, subject: "ORDER", entityId: order.id, orderId: order.id, orderNumber: order.orderNumber, status: order.status, enteredAt, hoursOver: result.hoursOver });
    }
  }

  // Returns: createdAt for a new request; updatedAt approximates the time of the last status change.
  const returns = await db.returnRequest.findMany({
    where: { status: { in: RETURN_SLA_STATUSES }, createdAt: { lt: cutoff }, orderItem: { order: { isDemo: false } } },
    select: {
      id: true, status: true, createdAt: true, updatedAt: true,
      orderItem: { select: { order: { select: { id: true, orderNumber: true } } } },
    },
    orderBy: { createdAt: "asc" },
    take: 500,
  });
  for (const item of returns) {
    const enteredAt = item.status === "REQUESTED" ? item.createdAt : item.updatedAt;
    const order = item.orderItem.order;
    for (const rule of rulesFor("RETURN", item.status)) {
      const result = evaluateSla(rule, { status: item.status, enteredAt, now });
      if (result) breaches.push({ rule, subject: "RETURN", entityId: item.id, orderId: order.id, orderNumber: order.orderNumber, status: item.status, enteredAt, hoursOver: result.hoursOver });
    }
  }

  // Seller sub-orders: the step's own timestamp shows when the current status began.
  const subOrders = await db.sellerSubOrder.findMany({
    where: {
      status: { in: ["NEW", "ACCEPTED", "PACKED"] },
      cancellationRequestedAt: null,
      createdAt: { lt: cutoff },
      order: { isDemo: false, status: { notIn: ["CANCELLED", "DELIVERED", "RETURNED"] } },
    },
    select: {
      id: true, status: true, createdAt: true, acceptedAt: true, packedAt: true,
      order: { select: { id: true, orderNumber: true } },
      seller: { select: { id: true, name: true, businessName: true } },
    },
    orderBy: { createdAt: "asc" },
    take: 500,
  });
  for (const sub of subOrders) {
    const enteredAt = (sub.status === "ACCEPTED" ? sub.acceptedAt : sub.status === "PACKED" ? sub.packedAt : null) ?? sub.createdAt;
    for (const rule of rulesFor("SELLER", sub.status)) {
      const result = evaluateSla(rule, { status: sub.status, enteredAt, now });
      if (result) {
        breaches.push({
          rule, subject: "SELLER", entityId: sub.id, orderId: sub.order.id, orderNumber: sub.order.orderNumber, status: sub.status,
          enteredAt, hoursOver: result.hoursOver, sellerName: sub.seller.businessName || sub.seller.name, sellerId: sub.seller.id,
        });
      }
    }
  }

  return { breaches, checkedOrders: orders.length, checkedReturns: returns.length, checkedSellerOrders: subOrders.length };
}
