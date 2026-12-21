import { db } from "@/lib/db";

// Seller dashboard data. Every number comes from the database for this seller only.
// Money shown is what the seller earns (ledger), never the commission rate.

const IST = "Asia/Kolkata";
const DAY = 86400000;
const EXCLUDED_ORDER = ["CANCELLED", "PAYMENT_PENDING"] as const;
export const RANGE_OPTIONS = [7, 30, 90, 365] as const;
export type RangeDays = (typeof RANGE_OPTIONS)[number];

const dayKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const monthKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit" }).format(date);
const num = (value: { toString(): string } | null | undefined) => Number(value?.toString() ?? 0);

export function istStartOfToday(now: Date) {
  const key = dayKey(now); // YYYY-MM-DD in IST
  return new Date(`${key}T00:00:00+05:30`);
}

export function rangeWindow(days: number, now = new Date()) {
  const end = now;
  const start = new Date(istStartOfToday(now).getTime() - (days - 1) * DAY);
  const prevEnd = new Date(start.getTime() - 1);
  const prevStart = new Date(start.getTime() - days * DAY);
  return { start, end, prevStart, prevEnd };
}

export async function loadSellerDashboard(sellerId: string, days: number, now = new Date()) {
  const { start, end, prevStart, prevEnd } = rangeWindow(days, now);
  const todayStart = istStartOfToday(now);
  const orderFilter = (from: Date, to: Date) => ({ placedAt: { gte: from, lte: to }, status: { notIn: [...EXCLUDED_ORDER] } });

  const [
    items, prevSalesAgg, todaySalesAgg, subOrdersInRange, pipeline, readyOpen, shipmentsInRange, returnsInRange,
    accruals, prevAccruals, ledgerBalance, openPayouts, lowStockVariants, pendingApproval, recentSubOrders,
    recentPayouts, recentReviews, reviewAgg, notifications, soldUnitsAgg,
  ] = await Promise.all([
    db.orderItem.findMany({
      where: { sellerId, order: orderFilter(start, end) },
      select: { lineTotal: true, quantity: true, titleSnapshot: true, orderId: true, order: { select: { placedAt: true } }, product: { select: { category: { select: { name: true } } } } },
    }),
    db.orderItem.aggregate({ where: { sellerId, order: orderFilter(prevStart, prevEnd) }, _sum: { lineTotal: true } }),
    db.orderItem.aggregate({ where: { sellerId, order: orderFilter(todayStart, end) }, _sum: { lineTotal: true } }),
    db.sellerSubOrder.groupBy({ by: ["status"], where: { sellerId, createdAt: { gte: start, lte: end } }, _count: { _all: true } }),
    db.sellerSubOrder.groupBy({ by: ["status"], where: { sellerId, status: { in: ["NEW", "ACCEPTED", "PACKED", "READY_TO_SHIP"] } }, _count: { _all: true } }),
    // Ready-to-ship parcels the courier has not picked up yet (order still before SHIPPED).
    db.sellerSubOrder.count({ where: { sellerId, status: "READY_TO_SHIP", order: { status: { in: ["CONFIRMED", "PROCESSING", "PACKING"] } } } }),
    db.shipment.groupBy({ by: ["status"], where: { sellerId, createdAt: { gte: start, lte: end } }, _count: { _all: true } }),
    db.returnRequest.findMany({ where: { createdAt: { gte: start, lte: end }, orderItem: { sellerId } }, select: { status: true, createdAt: true } }),
    db.sellerLedgerEntry.aggregate({ where: { sellerId, entryType: "ACCRUAL", createdAt: { gte: start, lte: end } }, _sum: { amount: true } }),
    db.sellerLedgerEntry.aggregate({ where: { sellerId, entryType: "ACCRUAL", createdAt: { gte: prevStart, lte: prevEnd } }, _sum: { amount: true } }),
    db.sellerLedgerEntry.aggregate({ where: { sellerId }, _sum: { amount: true } }),
    db.sellerPayout.aggregate({ where: { sellerId, status: { in: ["DRAFT", "APPROVED", "PROCESSING"] } }, _sum: { amount: true } }),
    db.productVariant.findMany({
      where: { isActive: true, product: { sellerId } },
      select: { id: true, sku: true, stock: true, lowStockThreshold: true, product: { select: { title: true } } },
      take: 500,
    }),
    db.product.findMany({ where: { sellerId, status: "PENDING_APPROVAL" }, select: { id: true, title: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 6 }),
    db.sellerSubOrder.findMany({
      where: { sellerId, createdAt: { gte: start, lte: end } },
      orderBy: { createdAt: "desc" }, take: 8,
      select: { id: true, status: true, createdAt: true, order: { select: { orderNumber: true } } },
    }),
    db.sellerPayout.findMany({ where: { sellerId }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, amount: true, status: true, createdAt: true, paidAt: true, reference: true } }),
    db.review.findMany({ where: { product: { sellerId } }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, rating: true, title: true, status: true, createdAt: true, product: { select: { title: true } } } }),
    db.review.aggregate({ where: { product: { sellerId }, createdAt: { gte: start, lte: end } }, _avg: { rating: true }, _count: { _all: true } }),
    db.notification.findMany({ where: { audience: "SELLER", data: { path: ["sellerId"], equals: sellerId } }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, title: true, createdAt: true, status: true } }),
    db.orderItem.aggregate({ where: { sellerId, order: orderFilter(start, end) }, _sum: { quantity: true } }),
  ]);
  // Earnings for the last 12 months (monthly chart), plus previous-period items and daily cancellations for trends.
  const [accrualRows, prevItemRows, cancelledRows] = await Promise.all([
    db.sellerLedgerEntry.findMany({
      where: { sellerId, entryType: "ACCRUAL", createdAt: { gte: new Date(now.getTime() - 365 * DAY) } },
      select: { amount: true, createdAt: true },
    }),
    db.orderItem.findMany({ where: { sellerId, order: orderFilter(prevStart, prevEnd) }, select: { lineTotal: true, order: { select: { placedAt: true } } } }),
    db.sellerSubOrder.findMany({ where: { sellerId, status: "CANCELLED", createdAt: { gte: start, lte: end } }, select: { createdAt: true } }),
  ]);

  // Sales and orders per IST day
  const salesByDay = new Map<string, { sales: number; orders: Set<string> }>();
  for (let i = 0; i < days; i++) {
    const key = dayKey(new Date(start.getTime() + i * DAY));
    salesByDay.set(key, { sales: 0, orders: new Set() });
  }
  const bestSellers = new Map<string, { units: number; revenue: number }>();
  const categories = new Map<string, number>();
  let totalSales = 0;
  for (const item of items) {
    const revenue = num(item.lineTotal);
    totalSales += revenue;
    const key = dayKey(item.order.placedAt);
    const bucket = salesByDay.get(key);
    if (bucket) { bucket.sales += revenue; bucket.orders.add(item.orderId); }
    const best = bestSellers.get(item.titleSnapshot) ?? { units: 0, revenue: 0 };
    best.units += item.quantity;
    best.revenue += revenue;
    bestSellers.set(item.titleSnapshot, best);
    const catName = item.product?.category?.name ?? "Other";
    categories.set(catName, (categories.get(catName) ?? 0) + revenue);
  }
  const series = [...salesByDay.entries()].map(([key, v]) => ({ key, sales: v.sales, orders: v.orders.size }));
  const uniqueOrders = new Set(items.map((i) => i.orderId)).size;

  // Daily trend series, aligned to the same day index as `series`.
  const dayIdx = new Map<string, number>(series.map((r, i) => [r.key, i] as const));
  const prevIdx = new Map<string, number>(Array.from({ length: days }, (_, i) => [dayKey(new Date(prevStart.getTime() + i * DAY)), i] as const));
  const prevSalesDaily = new Array<number>(days).fill(0);
  for (const row of prevItemRows) {
    const i = prevIdx.get(dayKey(row.order.placedAt));
    if (i !== undefined) prevSalesDaily[i] = (prevSalesDaily[i] ?? 0) + num(row.lineTotal);
  }
  const cancelledDaily = new Array<number>(days).fill(0);
  for (const row of cancelledRows) {
    const i = dayIdx.get(dayKey(row.createdAt));
    if (i !== undefined) cancelledDaily[i] = (cancelledDaily[i] ?? 0) + 1;
  }
  const returnsDaily = new Array<number>(days).fill(0);
  for (const row of returnsInRange) {
    const i = dayIdx.get(dayKey(row.createdAt));
    if (i !== undefined) returnsDaily[i] = (returnsDaily[i] ?? 0) + 1;
  }
  let running = 0;
  const trendData = {
    labels: series.map((r) => r.key),
    sales: series.map((r) => r.sales),
    prevSales: prevSalesDaily,
    cumulativeRevenue: series.map((r) => (running += r.sales)),
    cancelled: cancelledDaily,
    returns: returnsDaily,
  };

  type Grouped = { status: string; _count: { _all: number } };
  const statusCount = (rows: Grouped[], status: string) => rows.find((r) => r.status === status)?._count._all ?? 0;
  const subTotal = subOrdersInRange.reduce((sum, r) => sum + r._count._all, 0);
  const cancelled = statusCount(subOrdersInRange, "CANCELLED");
  const shippedCount = shipmentsInRange.filter((r) => ["PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(r.status)).reduce((s, r) => s + r._count._all, 0);
  const deliveredCount = statusCount(shipmentsInRange, "DELIVERED");
  const soldUnits = soldUnitsAgg._sum.quantity ?? 0;
  const returnCount = returnsInRange.length;
  const lowStock = lowStockVariants.filter((v) => v.stock <= v.lowStockThreshold);

  const prevSales = num(prevSalesAgg._sum.lineTotal);
  const earned = num(accruals._sum.amount);
  const prevEarned = num(prevAccruals._sum.amount);
  const balance = num(ledgerBalance._sum.amount);
  const open = num(openPayouts._sum.amount);

  const cancelRate = subTotal ? cancelled / subTotal : 0;
  const returnRate = soldUnits ? returnCount / soldUnits : 0;
  const avgRating = reviewAgg._avg.rating ?? null;
  // JEEVA health score: starts at 100 and loses points for cancellations, returns and low stock.
  const penalties = [
    { label: "Cancellation rate", value: Math.round(cancelRate * 100), points: Math.min(40, Math.round(cancelRate * 200)) },
    { label: "Return rate", value: Math.round(returnRate * 100), points: Math.min(40, Math.round(returnRate * 200)) },
    { label: "Low-stock products", value: lowStock.length, points: Math.min(lowStock.length, 5) * 2 },
  ];
  const healthScore = Math.max(0, 100 - penalties.reduce((s, p) => s + p.points, 0));

  return {
    range: days,
    window: { start: start.toISOString(), end: end.toISOString() },
    kpis: {
      totalSales, prevSales, todaySales: num(todaySalesAgg._sum.lineTotal),
      totalOrders: uniqueOrders,
      pending: statusCount(pipeline, "NEW"),
      processing: statusCount(pipeline, "ACCEPTED") + statusCount(pipeline, "PACKED") + readyOpen,
      shipped: shippedCount,
      delivered: deliveredCount,
      cancelled,
      returns: returnCount,
      totalEarnings: earned, prevEarnings: prevEarned,
      pendingPayout: open,
      availableBalance: Math.max(0, balance - open),
      lowStock: lowStock.length,
    },
    series,
    orderStatus: subOrdersInRange.map((r) => ({ status: r.status, count: r._count._all })),
    bestSellers: [...bestSellers.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 5).map(([title, v]) => ({ title, ...v })),
    categories: [...categories.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, revenue]) => ({ name, revenue })),
    recentSubOrders: recentSubOrders.map((s) => ({ id: s.id, status: s.status, createdAt: s.createdAt, orderNumber: s.order.orderNumber })),
    lowStockList: lowStock.slice(0, 6).map((v) => ({ id: v.id, sku: v.sku, title: v.product.title, stock: v.stock, threshold: v.lowStockThreshold })),
    pendingApproval: pendingApproval.map((p) => ({ id: p.id, title: p.title, createdAt: p.createdAt })),
    recentPayouts: recentPayouts.map((p) => ({ id: p.id, amount: num(p.amount), status: p.status, createdAt: p.createdAt, paidAt: p.paidAt, reference: p.reference })),
    recentReviews: recentReviews.map((r) => ({ id: r.id, rating: r.rating, title: r.title, status: r.status, createdAt: r.createdAt, product: r.product.title })),
    notifications: notifications.map((n) => ({ id: n.id, title: n.title, createdAt: n.createdAt, status: n.status })),
    trend: trendData,
    health: { score: healthScore, penalties, cancelRate, returnRate, avgRating, reviewCount: reviewAgg._count._all, soldUnits, subTotal },
    monthly: (() => {
      const map = new Map<string, number>();
      for (const row of accrualRows) map.set(monthKey(row.createdAt), (map.get(monthKey(row.createdAt)) ?? 0) + num(row.amount));
      return [...map.entries()].map(([key, amount]) => ({ key, amount }));
    })(),
  };
}
