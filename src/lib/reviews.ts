import type { Prisma } from "@prisma/client";

/** Keeps the product's stored rating in step with its published reviews. Call inside the same transaction. */
export async function recomputeProductRating(tx: Prisma.TransactionClient, productId: string) {
  const stats = await tx.review.aggregate({ where: { productId, status: "PUBLISHED" }, _avg: { rating: true }, _count: { _all: true } });
  await tx.product.update({
    where: { id: productId },
    data: { ratingAvg: (stats._avg.rating ?? 0).toFixed(2), ratingCount: stats._count._all },
  });
}
