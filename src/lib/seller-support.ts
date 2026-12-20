import { db } from "@/lib/db";

// A ticket is linked to a seller only when the customer's own order has exactly one seller.
// Multi-seller orders stay unlinked so the owner can decide where the ticket belongs.
export async function sellerForOrder(orderNumber: string | null | undefined, customerId: string): Promise<string | null> {
  if (!orderNumber) return null;
  const order = await db.order.findFirst({ where: { orderNumber, userId: customerId }, select: { id: true } });
  if (!order) return null;
  const subs = await db.sellerSubOrder.findMany({ where: { orderId: order.id }, select: { sellerId: true }, distinct: ["sellerId"], take: 2 });
  const only = subs.length === 1 ? subs[0] : undefined;
  return only?.sellerId ?? null;
}
