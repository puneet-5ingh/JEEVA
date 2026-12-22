import { db } from "@/lib/db";
import { loadSellerRating } from "@/lib/seller-rating";

/**
 * Owner analytics for the marketplace: GMV, return and dispute rates, seller-wise and category-wise
 * performance, and fraud signals. Read-only; every list is capped so the page stays fast.
 */

export type FraudSignal = { kind: string; severity: "high" | "medium"; title: string; detail: string; href?: string };

const NON_CANCELLED = { notIn: ["CANCELLED"] as never[] };
const RTO_STATUSES = ["RTO_INITIATED", "RTO_IN_TRANSIT", "RTO_DELIVERED", "RETURNED_TO_SENDER"] as const;
const HIGH_VALUE_COD = 10000;

const normalise = (value: unknown) => (typeof value === "string" ? value.toLowerCase().replace(/[^a-z0-9]/g, "") : "");

export async function loadMarketplaceHealth(days: number, now = new Date()) {
  const since = new Date(now.getTime() - days * 86_400_000);
  const day = new Date(now.getTime() - 86_400_000);
  const week = new Date(now.getTime() - 7 * 86_400_000);
  const quarter = new Date(now.getTime() - 90 * 86_400_000);
  const orderRange = { isDemo: false, placedAt: { gte: since } };

  const [
    gmv, ordersCount, activeSellerRows, totalActiveSellers, delivered, returned, disputesOpened, subOrders, sellerCancelled,
    sellerItems, categoryItems, categoryReturns, sellerDisputes, reviewStats,
  ] = await Promise.all([
    db.order.aggregate({ where: { ...orderRange, status: NON_CANCELLED }, _sum: { grandTotal: true } }),
    db.order.count({ where: { ...orderRange, status: NON_CANCELLED } }),
    db.sellerSubOrder.groupBy({ by: ["sellerId"], where: { createdAt: { gte: since }, order: { isDemo: false } } }),
    db.seller.count({ where: { status: "ACTIVE" } }),
    db.orderItem.aggregate({ where: { order: { ...orderRange, status: "DELIVERED" } }, _sum: { quantity: true } }),
    db.returnRequest.aggregate({ where: { createdAt: { gte: since }, status: { not: "REJECTED" }, orderItem: { order: { isDemo: false } } }, _sum: { quantity: true } }),
    db.dispute.count({ where: { createdAt: { gte: since } } }),
    db.sellerSubOrder.count({ where: { createdAt: { gte: since }, order: { isDemo: false } } }),
    db.sellerSubOrder.count({ where: { createdAt: { gte: since }, status: "CANCELLED", cancellationRequestedAt: { not: null }, order: { isDemo: false } } }),
    db.orderItem.groupBy({ by: ["sellerId"], where: { sellerId: { not: null }, order: { ...orderRange, status: NON_CANCELLED } }, _sum: { lineTotal: true, quantity: true }, _count: { _all: true } }),
    db.orderItem.findMany({ where: { order: { ...orderRange, status: NON_CANCELLED } }, select: { quantity: true, lineTotal: true, product: { select: { category: { select: { id: true, name: true } } } } }, take: 20000 }),
    db.returnRequest.findMany({ where: { createdAt: { gte: since }, status: { not: "REJECTED" }, orderItem: { order: { isDemo: false } } }, select: { quantity: true, orderItem: { select: { sellerId: true, product: { select: { categoryId: true } } } } }, take: 20000 }),
    db.dispute.groupBy({ by: ["sellerId"], where: { createdAt: { gte: since }, sellerId: { not: null } }, _count: { _all: true } }),
    db.review.aggregate({ where: { status: "PUBLISHED" }, _avg: { rating: true }, _count: { _all: true } }),
  ]);

  const deliveredQty = delivered._sum.quantity ?? 0;
  const returnedQty = returned._sum.quantity ?? 0;
  const kpis = {
    gmv: Number(gmv._sum.grandTotal ?? 0),
    orders: ordersCount,
    activeSellers: activeSellerRows.length,
    totalActiveSellers,
    returnRate: deliveredQty ? returnedQty / deliveredQty : null,
    disputeRate: ordersCount ? disputesOpened / ordersCount : null,
    disputesOpened,
    sellerCancelRate: subOrders ? sellerCancelled / subOrders : null,
    averageRating: reviewStats._avg.rating === null ? null : Number(reviewStats._avg.rating),
    reviewCount: reviewStats._count._all,
  };

  // Category-wise performance.
  const categories = new Map<string, { name: string; units: number; revenue: number; returned: number }>();
  for (const item of categoryItems) {
    const cat = item.product.category;
    const row = categories.get(cat.id) ?? { name: cat.name, units: 0, revenue: 0, returned: 0 };
    row.units += item.quantity;
    row.revenue += Number(item.lineTotal);
    categories.set(cat.id, row);
  }
  const returnsBySeller = new Map<string, number>();
  for (const r of categoryReturns) {
    const row = categories.get(r.orderItem.product.categoryId);
    if (row) row.returned += r.quantity;
    if (r.orderItem.sellerId) returnsBySeller.set(r.orderItem.sellerId, (returnsBySeller.get(r.orderItem.sellerId) ?? 0) + r.quantity);
  }
  const categoryRows = [...categories.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 25);

  // Seller-wise performance: top 25 sellers by sales, with the same score buyers see as a badge.
  const topSellers = sellerItems
    .filter((row): row is typeof row & { sellerId: string } => Boolean(row.sellerId))
    .sort((a, b) => Number(b._sum.lineTotal ?? 0) - Number(a._sum.lineTotal ?? 0))
    .slice(0, 25);
  const sellerInfo = await db.seller.findMany({ where: { id: { in: topSellers.map((s) => s.sellerId) } }, select: { id: true, name: true, businessName: true } });
  const nameOf = new Map(sellerInfo.map((s) => [s.id, s.businessName || s.name]));
  const disputesOf = new Map(sellerDisputes.map((d) => [d.sellerId, d._count._all]));
  const ratings = await Promise.all(topSellers.map((s) => loadSellerRating(s.sellerId, now)));
  const sellerRows = topSellers.map((s, index) => {
    const units = s._sum.quantity ?? 0;
    const returnedUnits = returnsBySeller.get(s.sellerId) ?? 0;
    const rating = ratings[index]!;
    return {
      id: s.sellerId,
      name: nameOf.get(s.sellerId) ?? "Seller",
      sales: Number(s._sum.lineTotal ?? 0),
      units,
      returnRate: units ? returnedUnits / units : null,
      disputes: disputesOf.get(s.sellerId) ?? 0,
      onTimeRate: rating.onTimeRate,
      reviewAverage: rating.reviewAverage,
      trusted: rating.trusted,
    };
  });

  return { kpis, categoryRows, sellerRows, signals: await loadFraudSignals({ now, day, week, quarter }) };
}

async function loadFraudSignals({ now, day, week, quarter }: { now: Date; day: Date; week: Date; quarter: Date }): Promise<FraudSignal[]> {
  const signals: FraudSignal[] = [];

  const [byEmailDay, failedByOrder, rtoOrders, highCod, newSellers, recentAddresses, disputeHeavy] = await Promise.all([
    db.order.groupBy({ by: ["email"], where: { isDemo: false, placedAt: { gte: day } }, _count: { _all: true }, having: { email: { _count: { gte: 4 } } } }),
    db.payment.findMany({ where: { status: "FAILED", createdAt: { gte: day }, order: { isDemo: false } }, select: { order: { select: { email: true } } }, take: 5000 }),
    db.shipment.findMany({ where: { status: { in: [...RTO_STATUSES] }, createdAt: { gte: quarter }, order: { isDemo: false } }, select: { order: { select: { email: true, phone: true } } }, take: 5000 }),
    db.order.findMany({
      where: { isDemo: false, placedAt: { gte: week }, grandTotal: { gte: HIGH_VALUE_COD }, status: { notIn: ["CANCELLED", "DELIVERED", "RETURNED", "REFUNDED"] as never[] }, payments: { some: { provider: "COD" } } },
      select: { id: true, orderNumber: true, grandTotal: true, codVerifiedAt: true },
      take: 50,
    }),
    db.seller.findMany({ where: { status: "ACTIVE", approvedAt: { gte: new Date(now.getTime() - 14 * 86_400_000) } }, select: { id: true, name: true, businessName: true, _count: { select: { products: true } } } }),
    db.order.findMany({ where: { isDemo: false, placedAt: { gte: new Date(now.getTime() - 30 * 86_400_000) } }, select: { userId: true, email: true, shippingAddress: true }, take: 20000 }),
    db.dispute.groupBy({ by: ["userId"], where: { createdAt: { gte: quarter } }, _count: { _all: true }, having: { userId: { _count: { gte: 3 } } } }),
  ]);

  for (const row of byEmailDay) {
    signals.push({ kind: "ORDER_VELOCITY", severity: row._count._all >= 8 ? "high" : "medium", title: "Many orders from one buyer in 24 hours", detail: `${row.email}: ${row._count._all} orders`, href: `/admin/orders?q=${encodeURIComponent(row.email)}` });
  }

  const failed = new Map<string, number>();
  for (const p of failedByOrder) failed.set(p.order.email, (failed.get(p.order.email) ?? 0) + 1);
  for (const [email, count] of failed) {
    if (count >= 3) signals.push({ kind: "FAILED_PAYMENTS", severity: count >= 6 ? "high" : "medium", title: "Repeated failed payments", detail: `${email}: ${count} failed attempts in 24 hours`, href: `/admin/orders?q=${encodeURIComponent(email)}` });
  }

  const rto = new Map<string, number>();
  for (const s of rtoOrders) {
    const key = s.order.phone || s.order.email;
    rto.set(key, (rto.get(key) ?? 0) + 1);
  }
  for (const [who, count] of rto) {
    if (count >= 2) signals.push({ kind: "REPEAT_RTO", severity: count >= 4 ? "high" : "medium", title: "Repeated returned-to-origin parcels", detail: `${who}: ${count} RTO parcels in 90 days. Consider COD verification or prepaid-only.` });
  }

  for (const order of highCod) {
    signals.push({ kind: "HIGH_VALUE_COD", severity: order.codVerifiedAt ? "medium" : "high", title: "High-value COD order", detail: `${order.orderNumber}: ₹${Number(order.grandTotal).toLocaleString("en-IN")}${order.codVerifiedAt ? " (COD code verified)" : " (COD not verified)"}`, href: `/admin/orders/${order.id}` });
  }

  for (const seller of newSellers) {
    if (seller._count.products >= 20) signals.push({ kind: "NEW_SELLER_BULK", severity: seller._count.products >= 50 ? "high" : "medium", title: "New seller listing many products", detail: `${seller.businessName || seller.name}: ${seller._count.products} products within 14 days of approval`, href: "/admin/seller-approvals" });
  }

  const addressAccounts = new Map<string, Set<string>>();
  for (const order of recentAddresses) {
    const a = (order.shippingAddress ?? {}) as Record<string, unknown>;
    const key = `${normalise(a.line1)}|${normalise(a.pincode)}`;
    if (key.length < 8) continue;
    const set = addressAccounts.get(key) ?? new Set<string>();
    set.add(order.userId ?? order.email);
    addressAccounts.set(key, set);
  }
  for (const [key, accounts] of addressAccounts) {
    if (accounts.size >= 3) signals.push({ kind: "SHARED_ADDRESS", severity: accounts.size >= 5 ? "high" : "medium", title: "One delivery address used by several accounts", detail: `${accounts.size} accounts in 30 days at pincode ${key.split("|")[1]}` });
  }

  if (disputeHeavy.length) {
    const users = await db.user.findMany({ where: { id: { in: disputeHeavy.map((d) => d.userId) } }, select: { id: true, email: true } });
    const emailOf = new Map(users.map((u) => [u.id, u.email]));
    for (const row of disputeHeavy) {
      signals.push({ kind: "DISPUTE_HEAVY", severity: "medium", title: "Buyer with many disputes", detail: `${emailOf.get(row.userId) ?? "Buyer"}: ${row._count._all} disputes in 90 days`, href: "/admin/disputes" });
    }
  }

  return signals.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "high" ? -1 : 1));
}
