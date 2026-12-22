import { db } from "@/lib/db";

/**
 * Deals (flash sales): a percentage off selected products for a fixed time window.
 *
 * Every price the shopper sees and pays goes through dealPricePaise, so the cart, the checkout quote,
 * COD orders and online orders always agree. The deal price is rounded to whole rupees.
 */

export type ActiveDeal = { flashSaleId: string; name: string; bps: number; endsAt: Date };

/** Basis points (1% = 100) from a stored percentage, capped at 90% off. */
export const percentToBps = (percent: unknown) => Math.min(9000, Math.max(0, Math.round(Number(percent) * 100)));

/** The best running deal for each product. Products without one are absent from the map. */
export async function activeDealsFor(productIds: string[], now = new Date()): Promise<Map<string, ActiveDeal>> {
  const ids = [...new Set(productIds)];
  const deals = new Map<string, ActiveDeal>();
  if (!ids.length) return deals;
  const rows = await db.flashSaleProduct.findMany({
    where: { productId: { in: ids }, flashSale: { isActive: true, startsAt: { lte: now }, endsAt: { gt: now } } },
    select: { productId: true, flashSale: { select: { id: true, name: true, discountPercent: true, endsAt: true } } },
  });
  for (const row of rows) {
    const bps = percentToBps(row.flashSale.discountPercent);
    const current = deals.get(row.productId);
    if (bps > 0 && (!current || bps > current.bps)) deals.set(row.productId, { flashSaleId: row.flashSale.id, name: row.flashSale.name, bps, endsAt: row.flashSale.endsAt });
  }
  return deals;
}

/** Price after the deal, in paise, rounded to whole rupees. Never more than the original price. */
export function dealPricePaise(basePaise: number, bps: number | undefined): number {
  if (!bps || bps <= 0 || !Number.isSafeInteger(basePaise) || basePaise <= 0) return basePaise;
  const discounted = Math.round((basePaise * (10000 - bps)) / 10000 / 100) * 100;
  return Math.min(basePaise, Math.max(100, discounted));
}

type PricedRow = { id: string; price: { toString(): string }; compareAtPrice: { toString(): string } | null; sellerId?: string | null };

/**
 * Store pages: replaces each product's price with what one unit costs at checkout — the running deal or an
 * approved seller offer, whichever is lower (see src/lib/pricing.ts) — so cards and pages match the cart.
 */
export async function withDealPricing<T extends PricedRow>(rows: T[], now = new Date()): Promise<(T & { dealBadge?: string; dealEndsAt?: Date; offerBadge?: string })[]> {
  // Loaded lazily: pricing.ts depends on this module.
  const { withStorePricing } = await import("@/lib/pricing");
  return withStorePricing(rows, now);
}
