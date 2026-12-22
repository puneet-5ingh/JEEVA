import type { DisputeReason, DisputeStatus, Prisma } from "@prisma/client";

/**
 * Marketplace disputes.
 * A buyer opens one for an order problem; buyer, seller and admin write in one thread; the admin decides.
 * A decision only records the outcome. Refunds still go through the order's refund action (owner only),
 * and the seller's payable for a disputed item stays on hold until the dispute is closed.
 */

export const DISPUTE_REASONS: { value: DisputeReason; label: string }[] = [
  { value: "NOT_RECEIVED", label: "Item not received" },
  { value: "DAMAGED", label: "Item arrived damaged" },
  { value: "WRONG_ITEM", label: "Wrong item delivered" },
  { value: "NOT_AS_DESCRIBED", label: "Item not as described" },
  { value: "MISSING_PARTS", label: "Parts or items missing" },
  { value: "OTHER", label: "Something else" },
];

export const DISPUTE_STATUS_LABELS: Record<DisputeStatus, string> = {
  OPEN: "Waiting for seller",
  SELLER_RESPONDED: "Seller responded",
  UNDER_REVIEW: "JEEVA reviewing",
  RESOLVED_REFUND: "Resolved: full refund",
  RESOLVED_PARTIAL_REFUND: "Resolved: partial refund",
  RESOLVED_SELLER: "Resolved in seller's favour",
  CLOSED: "Closed",
};

export const OPEN_DISPUTE_STATUSES: DisputeStatus[] = ["OPEN", "SELLER_RESPONDED", "UNDER_REVIEW"];
export const RESOLUTION_STATUSES = ["RESOLVED_REFUND", "RESOLVED_PARTIAL_REFUND", "RESOLVED_SELLER", "CLOSED"] as const;

/** Orders that have left the warehouse can be disputed for 45 days after they were placed. */
export const DISPUTE_ORDER_STATUSES = ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "PARTIALLY_FULFILLED", "FULFILLED", "RETURN_REQUESTED", "RETURNED"] as const;
export const DISPUTE_WINDOW_DAYS = 45;
export const SELLER_RESPONSE_HOURS = 48;

export function disputeEligibility(order: { status: string; placedAt: Date }, now = new Date()): { ok: true } | { ok: false; reason: string } {
  if (!(DISPUTE_ORDER_STATUSES as readonly string[]).includes(order.status)) {
    return { ok: false, reason: "You can report a problem once the order has shipped. To cancel before shipping, use Cancel order." };
  }
  if (now.getTime() - order.placedAt.getTime() > DISPUTE_WINDOW_DAYS * 86_400_000) {
    return { ok: false, reason: `Problems can be reported within ${DISPUTE_WINDOW_DAYS} days of ordering. Please contact support.` };
  }
  return { ok: true };
}

export const isOpenDispute = (status: DisputeStatus) => OPEN_DISPUTE_STATUSES.includes(status);

/** Open disputes that should hold a seller's payable for this order item. */
export function heldByDisputeWhere(item: { id: string; orderId: string; sellerId: string | null }): Prisma.DisputeWhereInput {
  return {
    orderId: item.orderId,
    status: { in: OPEN_DISPUTE_STATUSES },
    OR: [{ orderItemId: item.id }, { orderItemId: null, ...(item.sellerId ? { sellerId: item.sellerId } : {}) }],
  };
}

export const disputeReasonLabel = (reason: DisputeReason) => DISPUTE_REASONS.find((r) => r.value === reason)?.label ?? reason;
