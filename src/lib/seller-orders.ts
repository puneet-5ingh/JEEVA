import type { Prisma } from "@prisma/client";

// Opens one sub-order per seller on a confirmed order and tells each seller about it.
// Runs inside the transaction that confirms the order, so sellers never see an unpaid order.
export async function openSellersForOrder(tx: Prisma.TransactionClient, input: { orderId: string; orderNumber: string }) {
  const items = await tx.orderItem.findMany({
    where: { orderId: input.orderId, sellerId: { not: null } },
    select: { sellerId: true },
  });
  const counts = new Map<string, number>();
  for (const item of items) {
    if (item.sellerId) counts.set(item.sellerId, (counts.get(item.sellerId) ?? 0) + 1);
  }
  if (counts.size === 0) return;
  const sellerIds = [...counts.keys()];

  await tx.sellerSubOrder.createMany({
    data: sellerIds.map((sellerId) => ({ orderId: input.orderId, sellerId, status: "NEW" as const })),
    skipDuplicates: true,
  });

  const appUrl = process.env.APP_URL?.replace(/\/$/, "");
  const portalLink = appUrl ? ` (${appUrl}/seller/orders?order=${encodeURIComponent(input.orderNumber)})` : "";

  const sellers = await tx.seller.findMany({ where: { id: { in: sellerIds } }, select: { id: true, email: true } });
  const rows = sellers
    .filter((seller) => seller.email)
    .map((seller) => ({
      audience: "SELLER",
      channel: "EMAIL" as const,
      type: "SELLER_NEW_ORDER",
      title: "New order for your products",
      body: `Order ${input.orderNumber} has ${counts.get(seller.id) ?? 0} item(s) for your store. Accept it in the seller portal${portalLink}.`,
      recipient: seller.email,
      status: "PENDING" as const,
      dedupeKey: `seller-new-order-${input.orderId}-${seller.id}`,
      data: { sellerId: seller.id, orderId: input.orderId, orderNumber: input.orderNumber },
    }));
  if (rows.length) await tx.notification.createMany({ data: rows, skipDuplicates: true });
}
