import { NextResponse } from "next/server";
import type { OrderStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";

export const FULFILMENT_STATUSES = ["NEW", "ACCEPTED", "PACKED", "READY_TO_SHIP", "CANCELLED"] as const;
export type FulfilmentStatus = (typeof FULFILMENT_STATUSES)[number];

export const FULFILMENT_ACTIONS = ["accept", "packed", "ready", "request_cancel"] as const;
export type FulfilmentAction = (typeof FULFILMENT_ACTIONS)[number];

// Parent order statuses in which a seller may still act on a sub-order.
// Sellers see and act on an order only after the store confirms it (or the payment is verified).
export const OPEN_ORDER_STATUSES: OrderStatus[] = [
  "CONFIRMED", "PROCESSING", "PARTIALLY_FULFILLED", "PACKING", "ON_HOLD", "EXCEPTION",
];

export const STEP_FROM: Record<"accept" | "packed" | "ready", FulfilmentStatus> = { accept: "NEW", packed: "ACCEPTED", ready: "PACKED" };
export const STEP_TO: Record<"accept" | "packed" | "ready", FulfilmentStatus> = { accept: "ACCEPTED", packed: "PACKED", ready: "READY_TO_SHIP" };

// Creates missing sub-orders for this seller's open orders. Safe to repeat (unique on orderId + sellerId).
export async function syncSellerSubOrders(sellerId: string) {
  // Heal sub-orders whose parent order was cancelled before this sync existed.
  await db.sellerSubOrder.updateMany({
    where: { sellerId, cancelledAt: null, order: { status: { in: ["CANCELLED", "REFUNDED"] } } },
    data: { status: "CANCELLED", cancelledAt: new Date() },
  });
  const rows = await db.orderItem.findMany({
    where: { sellerId, order: { status: { in: OPEN_ORDER_STATUSES } } },
    select: { orderId: true },
    distinct: ["orderId"],
  });
  if (rows.length === 0) return;
  await db.sellerSubOrder.createMany({
    data: rows.map((row) => ({ orderId: row.orderId, sellerId, status: "NEW" as const })),
    skipDuplicates: true,
  });
}

export async function requireActiveSeller() {
  const customer = await getCustomerSession();
  if (!customer) return { error: NextResponse.json({ error: "Please sign in to continue." }, { status: 401 }) } as const;
  const seller = await db.seller.findUnique({ where: { userId: customer.id }, select: { id: true, status: true } });
  if (!seller || seller.status !== "ACTIVE") {
    return { error: NextResponse.json({ error: "This account is not an active seller." }, { status: 403 }) } as const;
  }
  return { customer, seller: { id: seller.id } } as const;
}

// Only the details a seller needs to pack and hand over. No phone, email or full street address.
export function shipToSummary(address: unknown) {
  const a = (address && typeof address === "object" ? address : {}) as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  return {
    name: text(a.fullName),
    city: text(a.city),
    state: text(a.state),
    pincode: text(a.pincode) || text(a.postalCode),
  };
}
