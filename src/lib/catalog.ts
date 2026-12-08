import type { Prisma } from "@prisma/client";

/**
 * Single source of truth for what the public may see.
 * Every storefront query (shop, search, product page, sitemap, recommendations)
 * MUST spread this into its `where`. Draft, archived and deleted products are never exposed.
 */
export const publicProductWhere = {
  status: "ACTIVE",
  deletedAt: null,
  category: { isActive: true },
} satisfies Prisma.ProductWhereInput;

/** Discount percentage from a compare-at ("was") price, rounded to a whole number. */
export function discountPercent(price: number, compareAt?: number | null): number {
  if (!compareAt || compareAt <= price) return 0;
  return Math.round(((compareAt - price) / compareAt) * 100);
}
