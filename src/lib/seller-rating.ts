import { db } from "@/lib/db";

/**
 * Seller performance over the last 90 days and the "Trusted Seller" badge.
 * Only aggregate percentages are shown to buyers. No order or customer details leave this module.
 */

export const RATING_WINDOW_DAYS = 90;
// Accept within 24 hours, then ready to ship within 48 hours (same limits as the seller SLA rules).
const ON_TIME_HOURS = 72;

export type SellerMetrics = {
  orders: number; // seller sub-orders created in the window, excluding ones still open
  readyOnTime: number;
  readyTotal: number;
  sellerCancelled: number;
  itemsDelivered: number;
  itemsReturned: number;
  reviewCount: number;
  reviewAverage: number | null;
};

export type SellerRating = SellerMetrics & {
  onTimeRate: number | null;
  returnRate: number | null;
  cancelRate: number | null;
  trusted: boolean;
  /** Why the badge is not shown yet. Owner and seller only, never buyers. */
  missing: string[];
};

export const TRUSTED_RULES = { minOrders: 10, minOnTime: 0.9, maxReturn: 0.1, maxCancel: 0.05, minRating: 4, minReviewsForRating: 5 };

const pct = (part: number, total: number) => (total > 0 ? part / total : null);

/** Pure scoring, so the badge rules are easy to test. */
export function scoreSeller(metrics: SellerMetrics): SellerRating {
  const onTimeRate = pct(metrics.readyOnTime, metrics.readyTotal);
  const returnRate = pct(metrics.itemsReturned, metrics.itemsDelivered);
  const cancelRate = pct(metrics.sellerCancelled, metrics.orders);
  const r = TRUSTED_RULES;
  const missing: string[] = [];
  if (metrics.orders < r.minOrders) missing.push(`At least ${r.minOrders} orders in ${RATING_WINDOW_DAYS} days (now ${metrics.orders})`);
  if (onTimeRate === null || onTimeRate < r.minOnTime) missing.push(`On-time dispatch ${Math.round(r.minOnTime * 100)}% or more`);
  if (returnRate !== null && returnRate > r.maxReturn) missing.push(`Return rate ${Math.round(r.maxReturn * 100)}% or less`);
  if (cancelRate !== null && cancelRate > r.maxCancel) missing.push(`Seller cancellations ${Math.round(r.maxCancel * 100)}% or less`);
  if (metrics.reviewCount >= r.minReviewsForRating && (metrics.reviewAverage ?? 0) < r.minRating) missing.push(`Average rating ${r.minRating} or more`);
  return { ...metrics, onTimeRate, returnRate, cancelRate, trusted: missing.length === 0, missing };
}

export async function loadSellerRating(sellerId: string, now = new Date()): Promise<SellerRating> {
  const since = new Date(now.getTime() - RATING_WINDOW_DAYS * 86_400_000);
  const [subOrders, delivered, returned, reviews] = await Promise.all([
    db.sellerSubOrder.findMany({
      where: { sellerId, createdAt: { gte: since }, order: { isDemo: false } },
      select: { status: true, createdAt: true, readyAt: true, cancelledAt: true, cancellationRequestedAt: true },
      take: 5000,
    }),
    db.orderItem.aggregate({ where: { sellerId, order: { isDemo: false, status: "DELIVERED", placedAt: { gte: since } } }, _sum: { quantity: true } }),
    db.returnRequest.aggregate({ where: { orderItem: { sellerId, order: { isDemo: false } }, createdAt: { gte: since }, status: { not: "REJECTED" } }, _sum: { quantity: true } }),
    db.review.aggregate({ where: { status: "PUBLISHED", product: { sellerId } }, _avg: { rating: true }, _count: { _all: true } }),
  ]);

  let readyOnTime = 0;
  let readyTotal = 0;
  let sellerCancelled = 0;
  let finished = 0;
  for (const sub of subOrders) {
    if (sub.readyAt) {
      readyTotal += 1;
      finished += 1;
      if (sub.readyAt.getTime() - sub.createdAt.getTime() <= ON_TIME_HOURS * 3_600_000) readyOnTime += 1;
    } else if (sub.status === "CANCELLED") {
      finished += 1;
      // A cancellation the seller asked for counts against them. Owner or buyer cancellations do not.
      if (sub.cancellationRequestedAt) sellerCancelled += 1;
    } else if (now.getTime() - sub.createdAt.getTime() > ON_TIME_HOURS * 3_600_000) {
      // Still not ready after the limit: already late.
      readyTotal += 1;
      finished += 1;
    }
  }

  return scoreSeller({
    orders: finished,
    readyOnTime,
    readyTotal,
    sellerCancelled,
    itemsDelivered: delivered._sum.quantity ?? 0,
    itemsReturned: returned._sum.quantity ?? 0,
    reviewCount: reviews._count._all,
    reviewAverage: reviews._avg.rating === null ? null : Math.round(Number(reviews._avg.rating) * 10) / 10,
  });
}

// Buyer pages read the rating often, so it is kept for 30 minutes per server process.
const cache = new Map<string, { at: number; value: SellerRating }>();
const CACHE_MS = 30 * 60 * 1000;

export async function cachedSellerRating(sellerId: string): Promise<SellerRating> {
  const hit = cache.get(sellerId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const value = await loadSellerRating(sellerId);
  if (cache.size > 5000) cache.clear();
  cache.set(sellerId, { at: Date.now(), value });
  return value;
}
