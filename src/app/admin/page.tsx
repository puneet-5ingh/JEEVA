import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import { DashboardCustomizer, DashboardWidget } from "@/components/admin/DashboardCustomizer";
import IdleLogoutToggle from "@/components/admin/IdleLogoutToggle";
import DashboardRefresh from "@/components/admin/DashboardRefresh";
import TrendChart from "@/components/admin/TrendChart";
import ExportButtons from "@/components/admin/ExportButtons";

export const dynamic = "force-dynamic";

type RangeKey = "today" | "yesterday" | "7d" | "30d" | "month" | "last-month" | "all";
const rangeLabels: Record<RangeKey, string> = {
  today: "Today", yesterday: "Yesterday", "7d": "7 Days", "30d": "30 Days",
  month: "This Month", "last-month": "Last Month", all: "All Time",
};
const money = (value: { toString(): string } | number | null | undefined) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value?.toString() ?? 0));
const count = (value: number) => value.toLocaleString("en-IN");
const label = (value: string) => value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
function dateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
function localBoundary(key: string) { return new Date(key + "T00:00:00+05:30"); }
function rangeFor(key: RangeKey, now = new Date()) {
  const today = dateKey(now);
  const todayStart = localBoundary(today);
  const addDays = (date: Date, days: number) => new Date(date.getTime() + days * 86400000);
  if (key === "all") return { from: undefined, to: undefined };
  if (key === "today") return { from: todayStart, to: addDays(todayStart, 1) };
  if (key === "yesterday") return { from: addDays(todayStart, -1), to: todayStart };
  if (key === "7d") return { from: addDays(todayStart, -6), to: addDays(todayStart, 1) };
  if (key === "30d") return { from: addDays(todayStart, -29), to: addDays(todayStart, 1) };
  const monthStart = localBoundary(today.slice(0, 7) + "-01");
  if (key === "month") return { from: monthStart, to: addDays(todayStart, 1) };
  const previousMonthEnd = monthStart;
  const previousMonthStart = localBoundary(new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 2, 1)).toISOString().slice(0, 10));
  return { from: previousMonthStart, to: previousMonthEnd };
}
function Stat({ title, value, hint, href, accent = false }: { title: string; value: string | number; hint: string; href: string; accent?: boolean }) {
  return <Link href={href} className="group border border-[#B99A68]/20 bg-[#111110] p-4 transition hover:border-[#B99A68]/60">
    <p className="text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">{title}</p>
    <p className={`mt-2 break-words font-display text-2xl ${accent ? "text-[#E7C990]" : "text-[#F5F0E7]"}`}>{value}</p>
    <p className="mt-2 text-[11px] text-[#777168]">{hint}</p>
  </Link>;
}
function BarList({ rows, total }: { rows: { name: string; value: number }[]; total: number }) {
  if (!rows.length) return <p className="py-5 text-sm text-[#777168]">No records in this period.</p>;
  return <div className="space-y-4">{rows.map((row) => <div key={row.name}>
    <div className="mb-1 flex justify-between gap-3 text-xs"><span className="text-[#D6CFC4]">{row.name}</span><span className="tabular-nums text-[#B99A68]">{count(row.value)}</span></div>
    <div className="h-1.5 overflow-hidden bg-white/10"><div className="h-full bg-[#B99A68]" style={{ width: `${Math.max(2, total ? (row.value / total) * 100 : 0)}%` }} /></div>
  </div>)}</div>;
}
function Panel({ title, eyebrow, children, href }: { title: string; eyebrow?: string; children: React.ReactNode; href?: string }) {
  return <section className="border border-[#B99A68]/20 bg-[#111110] p-5">
    <div className="mb-4 flex items-end justify-between gap-3"><div>{eyebrow && <p className="mb-1 text-[9px] uppercase tracking-[0.2em] text-[#B99A68]">{eyebrow}</p>}<h2 className="font-display text-2xl">{title}</h2></div>{href && <Link href={href} className="text-xs text-[#D9BD8D] underline underline-offset-4">View all</Link>}</div>
    {children}
  </section>;
}

const DONUT_COLORS = ["#B99A68", "#E7C990", "#8C7A5B", "#D9BD8D", "#5E5340", "#A7A198"];

/** Pure SVG donut (server-rendered, no chart library). Shares of the verified total. */
function PaymentMethodDonut({ rows, total }: { rows: { name: string; value: number }[]; total: number }) {
  const size = 160;
  const stroke = 26;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const slices = rows.filter((row) => row.value > 0);
  let offset = 0;
  return <div className="mb-5 flex flex-wrap items-center gap-6">
    <svg viewBox={`0 0 ${size} ${size}`} className="h-40 w-40 shrink-0" role="img" aria-label={`Payment method share of ${money(total)}`}>
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#2A2722" strokeWidth={stroke} />
      {total > 0 && slices.map((row, index) => {
        const length = (row.value / total) * circumference;
        const segment = <circle key={row.name} cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={DONUT_COLORS[index % DONUT_COLORS.length]} strokeWidth={stroke} strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-offset} transform={`rotate(-90 ${size / 2} ${size / 2})`}><title>{`${row.name}: ${money(row.value)}`}</title></circle>;
        offset += length;
        return segment;
      })}
      <text x="50%" y="50%" textAnchor="middle" fill="#F5F0E7" fontSize="15">{total > 0 ? money(total) : "No data"}</text>
      <text x="50%" y="64%" textAnchor="middle" fill="#777168" fontSize="9">Verified total</text>
    </svg>
    <ul className="min-w-0 flex-1 space-y-2 text-xs">{slices.map((row, index) => <li key={row.name} className="flex items-center justify-between gap-3"><span className="flex min-w-0 items-center gap-2 text-[#D6CFC4]"><span className="inline-block h-2.5 w-2.5 shrink-0" style={{ background: DONUT_COLORS[index % DONUT_COLORS.length] }} /><span className="truncate">{row.name}</span></span><span className="shrink-0 tabular-nums text-[#D9BD8D]">{total ? ((row.value / total) * 100).toFixed(1) : "0.0"}%</span></li>)}</ul>
  </div>;
}

export default async function OwnerDashboardPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) {
    // Signed-in staff go to their own home; everyone else to login.
    if (await getAdminSession()) redirect("/admin/staff-home");
    redirect("/admin/login?next=%2Fadmin");
  }
  const params = await searchParams;
  const allowed: RangeKey[] = ["today", "yesterday", "7d", "30d", "month", "last-month", "all"];
  const range = allowed.includes(params.range as RangeKey) ? params.range as RangeKey : "30d";
  let { from, to } = rangeFor(range);
  const parseDate = (value?: string) => {
    if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
    const parsed = localBoundary(value);
    return Number.isNaN(parsed.getTime()) || dateKey(parsed) !== value ? undefined : parsed;
  };
  if (range === "all" && (parseDate(params.from) || parseDate(params.to))) {
    from = parseDate(params.from);
    const end = parseDate(params.to);
    to = end ? new Date(end.getTime() + 86400000) : undefined;
    if (from && to && to <= from) {
      from = undefined;
      to = undefined;
    }
  }
  const orderWhere = from || to ? { placedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {};
  const paymentDateWhere = from || to ? { capturedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {};
  const period = rangeLabels[range];
  const nonCancelled = { notIn: ["CANCELLED"] as never[] };
  const periodDuration = from && to ? to.getTime() - from.getTime() : null;
  const previousFrom = periodDuration && from ? new Date(from.getTime() - periodDuration) : undefined;
  const previousTo = from;

  const [
    periodOrders, allOrders, orderStatuses, captured, codCollected, pendingPayments, paymentStatuses,
    paymentMethods, customers, activeProducts, totalProducts, categories, sellers, unconfiguredSuppliers, actionablePayouts, codAwaitingCollection, variants,
    pendingRefunds, returnRequests, failedShipments, shipmentExceptions, pendingReviews,
    openTickets, failedNotifications, recentOrders, topItems, recentActivity,
    allTimeSales, todaySales, monthSales, dailyPayments, periodOrderValue, previousCaptured,
    gatewayStatuses, repeatCustomerGroups, productViews, recentSearches, couponRedemptions,
    activeNewsletterSubscribers, delayedShipments, failedJobs, webhookErrors, recentAuditLogs, topSupplierSales, dormantProducts,
  ] = await Promise.all([
    db.order.count({ where: orderWhere }),
    db.order.count(),
    db.order.groupBy({ by: ["status"], where: orderWhere, _count: { _all: true } }),
    db.payment.aggregate({ where: { status: "CAPTURED", ...paymentDateWhere }, _sum: { amount: true }, _count: { _all: true } }),
    db.payment.aggregate({ where: { status: "COD_COLLECTED", ...(from || to ? { updatedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) }, _sum: { amount: true }, _count: { _all: true } }),
    db.payment.aggregate({ where: { status: { in: ["CREATED", "PROCESSING", "COD_PENDING"] }, ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) }, _sum: { amount: true }, _count: { _all: true } }),
    db.payment.groupBy({ by: ["status"], where: from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}, _count: { _all: true } }),
    db.payment.groupBy({ by: ["method"], where: { OR: [
      { status: "CAPTURED", ...(from || to ? { capturedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) },
      { status: "COD_COLLECTED", ...(from || to ? { updatedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) },
    ] }, _sum: { amount: true }, _count: { _all: true } }),
    db.user.count({ where: { role: "CUSTOMER", isActive: true } }),
    db.product.count({ where: { status: "ACTIVE", deletedAt: null } }),
    db.product.count({ where: { deletedAt: null } }),
    db.category.count({ where: { isActive: true } }),
    db.seller.count({ where: { status: "ACTIVE" } }),
    db.seller.count({ where: { status: "ACTIVE", settlementMode: null } }),
    db.sellerPayout.aggregate({ where: { status: { in: ["DRAFT", "APPROVED", "PROCESSING"] } }, _sum: { amount: true }, _count: { _all: true } }),
    db.payment.aggregate({ where: { status: "COD_PENDING", ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) }, _sum: { amount: true }, _count: { _all: true } }),
    db.productVariant.findMany({ where: { isActive: true, product: { status: "ACTIVE", deletedAt: null } }, select: { id: true, stock: true, lowStockThreshold: true, product: { select: { title: true, slug: true } } }, take: 10000 }),
    db.refund.aggregate({ where: { status: "PENDING" }, _sum: { amount: true }, _count: { _all: true } }),
    db.returnRequest.count({ where: { status: "REQUESTED" } }),
    db.shipment.count({ where: { status: { in: ["FAILED", "LOST", "DAMAGED"] } } }),
    db.shipment.count({ where: { status: { in: ["CREATED", "PICKED_UP"] }, trackingNumber: null } }),
    db.review.count({ where: { status: "PENDING" } }),
    db.supportTicket.count({ where: { status: { in: ["OPEN", "PENDING_CUSTOMER"] } } }),
    db.notification.count({ where: { audience: "OWNER", status: "FAILED" } }),
    db.order.findMany({ where: orderWhere, orderBy: { placedAt: "desc" }, take: 8, select: { id: true, orderNumber: true, email: true, status: true, grandTotal: true, placedAt: true, paymentMethodLabel: true, payments: { select: { status: true }, take: 1 } } }),
    db.orderItem.groupBy({ by: ["productId"], where: { order: { ...orderWhere, status: nonCancelled } }, _sum: { quantity: true, lineTotal: true }, orderBy: { _sum: { quantity: "desc" } }, take: 50 }),
    db.orderStatusHistory.findMany({ orderBy: { createdAt: "desc" }, take: 8, select: { id: true, status: true, note: true, createdAt: true, order: { select: { orderNumber: true } } } }),
    db.payment.aggregate({ where: { status: "CAPTURED" }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { status: "CAPTURED", capturedAt: { gte: rangeFor("today").from, lt: rangeFor("today").to } }, _sum: { amount: true } }),
    db.payment.aggregate({ where: { status: "CAPTURED", capturedAt: { gte: rangeFor("month").from, lt: rangeFor("month").to } }, _sum: { amount: true } }),
    db.payment.findMany({ where: { status: "CAPTURED", capturedAt: { gte: new Date((rangeFor("today").from?.getTime() ?? Date.now()) - 6 * 86400000), lt: rangeFor("today").to } }, select: { amount: true, capturedAt: true }, take: 10000 }),
    db.order.aggregate({ where: { ...orderWhere, status: nonCancelled }, _sum: { grandTotal: true }, _count: { _all: true } }),
    db.payment.aggregate({ where: previousFrom && previousTo ? { status: "CAPTURED", capturedAt: { gte: previousFrom, lt: previousTo } } : { id: "__no_previous_period__" }, _sum: { amount: true } }),
    db.payment.groupBy({ by: ["status"], where: { provider: "RAZORPAY", ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) }, _count: { _all: true } }),
    db.order.groupBy({ by: ["userId"], where: { ...orderWhere, userId: { not: null }, status: nonCancelled }, _count: { _all: true } }),
    db.productView.count({ where: from || to ? { viewedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {} }),
    db.searchLog.findMany({ where: from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}, orderBy: { createdAt: "desc" }, take: 150, select: { query: true, resultCount: true } }),
    db.couponRedemption.count({ where: from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {} }),
    db.newsletterSubscriber.count({ where: { confirmedAt: { not: null }, unsubscribedAt: null } }),
    db.shipment.count({ where: { estimatedDeliveryAt: { lt: new Date() }, status: { notIn: ["DELIVERED", "RETURNED_TO_SENDER", "FAILED", "LOST", "DAMAGED"] } } }),
    db.backgroundJob.count({ where: { status: "FAILED" } }),
    db.webhookEvent.count({ where: { error: { not: null } } }),
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 6, select: { id: true, action: true, entity: true, entityId: true, createdAt: true, actor: { select: { name: true, email: true } } } }),
    db.orderItem.groupBy({ by: ["sellerId"], where: { sellerId: { not: null }, order: { ...orderWhere, status: "DELIVERED" } }, _sum: { quantity: true, lineTotal: true }, orderBy: { _sum: { lineTotal: "desc" } }, take: 5 }),
    db.product.findMany({ where: { status: "ACTIVE", deletedAt: null, salesCount: 0, createdAt: { lt: new Date(Date.now() - 30 * 86400000) } }, orderBy: { createdAt: "asc" }, take: 6, select: { id: true, title: true, createdAt: true } }),
  ]);

  const visitorsToday = await db.visitorSession.count({ where: { startedAt: { gte: rangeFor("today").from } } });
  const abandonedCartCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const abandonedCarts = await db.cart.count({ where: { updatedAt: { lt: abandonedCartCutoff }, items: { some: { savedForLater: false } } } });
  const statusMap = new Map(orderStatuses.map((x) => [x.status, x._count._all]));
  const statusRows = orderStatuses.map((x) => ({ name: label(x.status), value: x._count._all })).sort((a, b) => b.value - a.value);
  const stockTotal = variants.reduce((sum, v) => sum + v.stock, 0);
  const lowVariants = variants.filter((v) => v.stock > 0 && v.stock <= v.lowStockThreshold);
  const outVariants = variants.filter((v) => v.stock <= 0);
  const topProducts = await db.product.findMany({ where: { id: { in: topItems.map((x) => x.productId) } }, select: { id: true, title: true, category: { select: { name: true } } } });
  const productMap = new Map(topProducts.map((p) => [p.id, p]));
  const categoryTotals = new Map<string, number>();
  for (const item of topItems) {
    const category = productMap.get(item.productId)?.category.name ?? "Uncategorised";
    categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + (item._sum.quantity ?? 0));
  }
  const topCategories = [...categoryTotals.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 5);
  const supplierDetails = await db.seller.findMany({ where: { id: { in: topSupplierSales.map((entry) => entry.sellerId).filter((id): id is string => Boolean(id)) } }, select: { id: true, name: true, businessName: true } });
  const supplierMap = new Map(supplierDetails.map((seller) => [seller.id, seller]));
  const methodRows = paymentMethods.map((x) => ({ name: x.method ? label(x.method) : "Not recorded", value: Number(x._sum.amount ?? 0) }));
  const methodTotal = methodRows.reduce((sum, x) => sum + x.value, 0);
  const nonCancelledOrderCount = periodOrderValue._count._all;
  const averageOrderValue = nonCancelledOrderCount ? Number(periodOrderValue._sum.grandTotal ?? 0) / nonCancelledOrderCount : 0;
  const repeatCustomers = repeatCustomerGroups.filter((group) => group._count._all > 1).length;
  const identifiedCustomers = repeatCustomerGroups.length;
  const repeatRate = identifiedCustomers ? (repeatCustomers / identifiedCustomers) * 100 : 0;
  const gatewayStatusMap = new Map(gatewayStatuses.map((row) => [row.status, row._count._all]));
  const resolvedGatewayAttempts = (gatewayStatusMap.get("CAPTURED") ?? 0) + (gatewayStatusMap.get("FAILED") ?? 0);
  const gatewaySuccessRate = resolvedGatewayAttempts ? ((gatewayStatusMap.get("CAPTURED") ?? 0) / resolvedGatewayAttempts) * 100 : null;
  const previousRevenue = Number(previousCaptured._sum.amount ?? 0);
  const currentOnlineRevenue = Number(captured._sum.amount ?? 0);
  const revenueChange = previousRevenue > 0 ? ((currentOnlineRevenue - previousRevenue) / previousRevenue) * 100 : null;
  const noResultSearches = new Map<string, number>();
  for (const entry of recentSearches) if (entry.resultCount === 0) noResultSearches.set(entry.query.trim(), (noResultSearches.get(entry.query.trim()) ?? 0) + 1);
  const missedSearchTerms = [...noResultSearches.entries()].filter(([query]) => query.length > 1).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const grossCollected = Number(captured._sum.amount ?? 0) + Number(codCollected._sum.amount ?? 0);
  const allTimeRevenue = Number(allTimeSales._sum.amount ?? 0);
  const salesByDay = new Map<string, number>();
  for (const payment of dailyPayments) {
    if (!payment.capturedAt) continue;
    const key = dateKey(payment.capturedAt);
    salesByDay.set(key, (salesByDay.get(key) ?? 0) + Number(payment.amount));
  }
  const salesBars = [6, 5, 4, 3, 2, 1, 0].map((daysAgo) => {
    const todayStart = rangeFor("today").from ?? new Date();
    const start = new Date(todayStart.getTime() - daysAgo * 86400000);
    const key = dateKey(start);
    return { day: new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" }).format(start), value: salesByDay.get(key) ?? 0 };
  });
  const maxBar = Math.max(1, ...salesBars.map((x) => x.value ?? 0));
  const sevenDayOnlineSales = salesBars.reduce((sum, day) => sum + day.value, 0);
  const thirtyDayRunRate = (sevenDayOnlineSales / 7) * 30;
  const alerts = [
    { title: "Low-stock variants", value: lowVariants.length, href: "/admin/products", detail: "At or below configured threshold" },
    { title: "Out-of-stock variants", value: outVariants.length, href: "/admin/products", detail: "Active product variants with no stock" },
    { title: "Pending refunds", value: pendingRefunds._count._all, href: "/admin/orders", detail: money(pendingRefunds._sum.amount) + " awaiting processing" },
    { title: "Supplier settlement setup", value: unconfiguredSuppliers, href: "/admin/sellers", detail: "Active suppliers need an owner-selected settlement policy" },
    { title: "Payouts awaiting action", value: actionablePayouts._count._all, href: "/admin/finance", detail: money(actionablePayouts._sum.amount) + " in draft / approval / processing — not marked paid" },
    { title: "Return requests", value: returnRequests, href: "/admin/orders", detail: "Awaiting owner review" },
    { title: "Shipment failures", value: failedShipments, href: "/admin/orders", detail: "Carrier/fulfilment exceptions" },
    { title: "Shipment setup gaps", value: shipmentExceptions, href: "/admin/orders", detail: "Created/picked-up shipment without AWB" },
    { title: "Review approvals", value: pendingReviews, href: "/admin/products", detail: "Customer reviews awaiting moderation" },
    { title: "Support tickets", value: openTickets, href: "/admin/support", detail: "Open or awaiting customer response" },
    { title: "Late shipments", value: delayedShipments, href: "/admin/shipping", detail: "Past estimated delivery date and not in a terminal state" },
    { title: "Webhook errors", value: webhookErrors, href: "/admin/readiness", detail: "Provider events with recorded processing errors" },
  ];
  const attentionTotal = alerts.reduce((sum, alert) => sum + alert.value, 0);
  const attentionAreas = alerts.filter((alert) => alert.value > 0).length;
  const orderHref = "/admin/orders";
  const maxStatus = Math.max(1, ...statusRows.map((x) => x.value));
  const formatDate = (date: Date) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(date);
  const rangeUrl = (key: RangeKey) => `/admin?range=${key}`;

  // 14-day performance: visitors, orders and revenue per IST day (one query each, aggregated in code).
  const trendStart = localBoundary(dateKey(new Date(Date.now() - 13 * 86400000)));
  const [trendOrders, trendVisits] = await Promise.all([
    db.order.findMany({ where: { placedAt: { gte: trendStart }, status: { notIn: ["CANCELLED"] as never[] } }, select: { placedAt: true, grandTotal: true } }),
    db.visitorSession.findMany({ where: { startedAt: { gte: trendStart } }, select: { startedAt: true, converted: true } }),
  ]);
  const trendKeys = Array.from({ length: 14 }, (_, i) => dateKey(new Date(trendStart.getTime() + i * 86400000 + 43200000)));
  const trendMap = new Map(trendKeys.map((key) => [key, { visitors: 0, orders: 0, revenue: 0 }]));
  for (const visit of trendVisits) {
    const bucket = trendMap.get(dateKey(visit.startedAt));
    if (bucket) bucket.visitors += 1;
  }
  for (const order of trendOrders) {
    const bucket = trendMap.get(dateKey(order.placedAt));
    if (bucket) {
      bucket.orders += 1;
      bucket.revenue += Number(order.grandTotal.toString());
    }
  }
  const trendRows = trendKeys.map((key) => {
    const row = trendMap.get(key) ?? { visitors: 0, orders: 0, revenue: 0 };
    const label = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" }).format(localBoundary(key));
    return { key, label, ...row };
  });
  const trendMaxVisitors = Math.max(1, ...trendRows.map((row) => row.visitors));
  const trendMaxOrders = Math.max(1, ...trendRows.map((row) => row.orders));
  const trendVisitTotal = trendRows.reduce((sum, row) => sum + row.visitors, 0);
  const trendOrderTotal = trendRows.reduce((sum, row) => sum + row.orders, 0);
  const trendRevenueTotal = trendRows.reduce((sum, row) => sum + row.revenue, 0);
  const trendConversion = trendVisitTotal ? (trendOrderTotal / trendVisitTotal) * 100 : null;
  const trendAov = trendOrderTotal ? trendRevenueTotal / trendOrderTotal : null;
  const trendBest = trendRows.reduce((best, row) => (row.revenue > best.revenue ? row : best), { key: "", label: "", visitors: 0, orders: 0, revenue: 0 });
  const prevStart = new Date(trendStart.getTime() - 14 * 86400000);
  const [prevOrderCount, prevVisitCount] = await Promise.all([
    db.order.count({ where: { placedAt: { gte: prevStart, lt: trendStart }, status: { notIn: ["CANCELLED"] as never[] } } }),
    db.visitorSession.count({ where: { startedAt: { gte: prevStart, lt: trendStart } } }),
  ]);
  const changeText = (current: number, previous: number) => {
    if (previous === 0) return current === 0 ? "No change vs previous 14 days" : "New vs previous 14 days";
    const pct = ((current - previous) / previous) * 100;
    return `${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct).toFixed(0)}% vs previous 14 days`;
  };
  // Operations, funnel and multi-vendor data (last 14 days unless stated).
  const nowMs = Date.now();
  const dayAgo = new Date(nowMs - 86400000);
  const twoDaysAgo = new Date(nowMs - 2 * 86400000);
  const monthAgo = new Date(nowMs - 30 * 86400000);
  const [funnelProductViews, funnelCarts, funnelPayments, returnCount, refundAgg, awaitingConfirm, overdueShipments, recentShipments, returnItems, sourceGroups] = await Promise.all([
    db.productView.count({ where: { viewedAt: { gte: trendStart } } }),
    db.cart.count({ where: { updatedAt: { gte: trendStart }, items: { some: { savedForLater: false } } } }),
    db.payment.count({ where: { createdAt: { gte: trendStart } } }),
    db.returnRequest.count({ where: { createdAt: { gte: trendStart } } }),
    db.refund.aggregate({ where: { createdAt: { gte: trendStart } }, _sum: { amount: true } }),
    db.order.count({ where: { status: { in: ["PENDING_CONFIRMATION", "ORDER_PLACED"] as never[] }, placedAt: { lt: dayAgo } } }),
    db.shipment.findMany({ where: { shippedAt: null, cancelledAt: null, createdAt: { lt: twoDaysAgo } }, select: { sellerId: true }, take: 2000 }),
    db.shipment.findMany({ where: { shippedAt: { gte: monthAgo }, cancelledAt: null }, select: { sellerId: true, shippedAt: true, order: { select: { placedAt: true } } }, take: 1000 }),
    db.returnRequest.findMany({ where: { createdAt: { gte: trendStart } }, select: { orderItem: { select: { sellerId: true } } }, take: 2000 }),
    db.visitorSession.groupBy({ by: ["source"], where: { startedAt: { gte: trendStart } }, _count: { _all: true } }),
  ]);

  // Per-seller operations. Shipments and returns without a seller are the owner's own stock.
  const ownerKey = "owner";
  const sellerStats = new Map<string, { overdue: number; hours: number[]; returns: number }>();
  const statFor = (id: string | null) => {
    const key = id ?? ownerKey;
    let entry = sellerStats.get(key);
    if (!entry) {
      entry = { overdue: 0, hours: [], returns: 0 };
      sellerStats.set(key, entry);
    }
    return entry;
  };
  for (const shipment of overdueShipments) statFor(shipment.sellerId).overdue += 1;
  for (const shipment of recentShipments) {
    if (shipment.shippedAt && shipment.order) statFor(shipment.sellerId).hours.push((shipment.shippedAt.getTime() - shipment.order.placedAt.getTime()) / 3600000);
  }
  for (const item of returnItems) statFor(item.orderItem.sellerId).returns += 1;
  const sellerIds = [...sellerStats.keys()].filter((key) => key !== ownerKey);
  const sellerNames = sellerIds.length ? await db.seller.findMany({ where: { id: { in: sellerIds } }, select: { id: true, name: true, businessName: true } }) : [];
  const sellerNameMap = new Map(sellerNames.map((seller) => [seller.id, seller.businessName || seller.name]));
  const sellerRows = [...sellerStats.entries()]
    .map(([key, entry]) => ({
      key,
      name: key === ownerKey ? "Direct / unassigned" : sellerNameMap.get(key) ?? "Seller",
      overdue: entry.overdue,
      avgHours: entry.hours.length ? entry.hours.reduce((sum, hours) => sum + hours, 0) / entry.hours.length : null,
      returns: entry.returns,
    }))
    .sort((a, b) => b.overdue - a.overdue || b.returns - a.returns);
  const allHours = [...sellerStats.values()].flatMap((entry) => entry.hours);
  const avgDispatchHours = allHours.length ? allHours.reduce((sum, hours) => sum + hours, 0) / allHours.length : null;
  const overdueTotal = overdueShipments.length;
  const returnRate = trendOrderTotal ? (returnCount / trendOrderTotal) * 100 : null;
  const refundTotal = Number(refundAgg._sum.amount?.toString() ?? 0);

  const funnel = [
    { label: "Visitors", value: trendVisitTotal, note: "Cookies accepted" },
    { label: "Product views", value: funnelProductViews, note: "Signed-in shoppers" },
    { label: "Carts with items", value: funnelCarts, note: "Signed-in shoppers" },
    { label: "Payment started", value: funnelPayments, note: "Reached payment step" },
    { label: "Orders", value: trendOrderTotal, note: "Non-cancelled" },
  ];
  const sourceRows = sourceGroups
    .map((group) => ({ name: group.source || "Unknown (before tracking)", value: group._count._all }))
    .sort((a, b) => b.value - a.value);

  const sellerShareRows = topSupplierSales
    .map((entry) => {
      const seller = entry.sellerId ? supplierMap.get(entry.sellerId) : null;
      return { name: seller?.businessName || seller?.name || "Unmapped supplier", value: Number(entry._sum.lineTotal?.toString() ?? 0) };
    })
    .filter((row) => row.value > 0);
  const sellerShareTotal = sellerShareRows.reduce((sum, row) => sum + row.value, 0);

  const exportRows: (string | number)[][] = [
    ["Metric", "Value"],
    ["Visitors (14 days)", trendVisitTotal],
    ["Orders (14 days)", trendOrderTotal],
    ["Revenue (14 days)", trendRevenueTotal.toFixed(2)],
    ["Average order value", trendAov === null ? "" : trendAov.toFixed(2)],
    ["Return rate %", returnRate === null ? "" : returnRate.toFixed(1)],
    ["Refund amount created", refundTotal.toFixed(2)],
    ["Orders unconfirmed over 24h", awaitingConfirm],
    ["Shipments not dispatched after 48h", overdueTotal],
    ["Average dispatch hours (30 days)", avgDispatchHours === null ? "" : avgDispatchHours.toFixed(1)],
    [],
    ["Date", "Visitors", "Orders", "Revenue"],
    ...trendRows.map((row) => [row.label, row.visitors, row.orders, row.revenue.toFixed(2)]),
    [],
    ["Seller", "Overdue dispatch", "Avg dispatch hours", "Returns"],
    ...sellerRows.map((row) => [row.name, row.overdue, row.avgHours === null ? "" : row.avgHours.toFixed(1), row.returns]),
  ];

  // Orders can exceed tracked visits (cookies declined, or orders before tracking began), so a rate above 100% is not meaningful.
  const trendComparable = trendVisitTotal > 0 && trendOrderTotal <= trendVisitTotal;

  return <main className="min-h-screen bg-[#090909] text-[#F5F0E7]">
    <div className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div><p className="mb-2 text-[10px] uppercase tracking-[0.28em] text-[#B99A68]">JEEVA · Owner administration</p><h1 className="font-display text-4xl sm:text-5xl">Good day{owner.name ? `, ${owner.name.split(" ")[0]}` : ""}</h1><p className="mt-2 text-sm text-[#A7A198]">Live business snapshot · Updated {formatDate(new Date())}</p></div>
        <IdleLogoutToggle />
      </header>

      <section className="border border-[#B99A68]/20 bg-[#111110] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Reporting period</p><p className="mt-1 text-sm text-[#A7A198]">{from ? formatDate(from) : "All recorded history"}{to ? ` — ${formatDate(new Date(to.getTime() - 1))}` : ""}</p></div><div className="flex flex-wrap gap-1">{(Object.keys(rangeLabels) as RangeKey[]).map((key) => <Link key={key} href={rangeUrl(key)} className={`border px-3 py-2 text-[11px] ${range === key ? "border-[#C7A46B] bg-[#B99A68]/15 text-[#E7C990]" : "border-white/10 text-[#A7A198] hover:border-[#B99A68]/50"}`}>{rangeLabels[key]}</Link>)}</div></div>
        <form action="/admin" className="flex flex-wrap items-end gap-2"><input type="hidden" name="range" value="all"/><label className="text-[10px] text-[#A7A198]">From<input aria-label="From date" type="date" name="from" className="mt-1 block border border-white/15 bg-[#090909] px-3 py-2 text-xs text-white" defaultValue={params.from}/></label><label className="text-[10px] text-[#A7A198]">To<input aria-label="To date" type="date" name="to" className="mt-1 block border border-white/15 bg-[#090909] px-3 py-2 text-xs text-white" defaultValue={params.to}/></label><button className="bg-[#C7A46B] px-4 py-2.5 text-xs font-semibold text-black">Apply custom range</button></form>
      </section>

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${attentionTotal ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
        <span>{attentionTotal ? `${count(attentionTotal)} items need your attention across ${count(attentionAreas)} areas` : "Nothing needs your attention right now"}</span>
        <DashboardRefresh />
      </section>
      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111110] to-[#111110] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Owner brief · {period}</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
          Verified sales {money(grossCollected)} · {count((statusMap.get("PENDING_CONFIRMATION") ?? 0) + (statusMap.get("ORDER_PLACED") ?? 0))} orders awaiting confirmation · {attentionTotal ? `${count(attentionTotal)} items across ${count(attentionAreas)} areas need attention` : "nothing needs attention right now"}.
        </p>
      </section>
      <DashboardCustomizer>
      <DashboardWidget id="metrics"><section><div className="mb-3 flex items-end justify-between"><h2 className="font-display text-2xl">Business metrics</h2><span className="text-[10px] uppercase tracking-widest text-[#777168]">Selected period · INR</span></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-7">
        <Stat title="Verified sales" value={money(grossCollected)} hint={`${count(captured._count._all + codCollected._count._all)} payments${revenueChange === null ? "" : ` · online ${revenueChange >= 0 ? "up" : "down"} ${Math.abs(revenueChange).toFixed(1)}% vs prior period`}`} href={orderHref} accent/>
        <Stat title="Visitors today" value={count(visitorsToday)} hint="Unique visits started today · open visitor analytics" href="/admin/analytics"/>
        <Stat title="All-time captured" value={money(allTimeRevenue)} hint="Verified online captured payments" href={orderHref}/>
        <Stat title="Today's sales" value={money(todaySales._sum.amount)} hint="Captured online payments today" href={orderHref}/>
        <Stat title="This month's sales" value={money(monthSales._sum.amount)} hint="Captured online payments this month" href={orderHref}/>
        <Stat title="Orders in period" value={count(periodOrders)} hint={`${count(allOrders)} lifetime orders`} href={orderHref}/>
        <Stat title="Pending orders" value={count((statusMap.get("PENDING_CONFIRMATION") ?? 0) + (statusMap.get("ORDER_PLACED") ?? 0))} hint="Awaiting owner confirmation" href={orderHref}/>
        <Stat title="Processing / packing" value={count((statusMap.get("PROCESSING") ?? 0) + (statusMap.get("PACKING") ?? 0))} hint="Being prepared for dispatch" href={orderHref}/>
        <Stat title="Delivered orders" value={count(statusMap.get("DELIVERED") ?? 0)} hint="Delivered in selected period" href={orderHref}/>
        <Stat title="Cancelled orders" value={count(statusMap.get("CANCELLED") ?? 0)} hint="Cancelled in selected period" href={orderHref}/>
        <Stat title="Active customers" value={count(customers)} hint="Registered active customer accounts" href="/admin/customers"/>
        <Stat title="Active products" value={count(activeProducts)} hint={`${count(totalProducts)} non-deleted catalogue products`} href="/admin/products"/>
        <Stat title="Pending payments" value={money(pendingPayments._sum.amount)} hint={`${count(pendingPayments._count._all)} payment attempts / COD pending`} href={orderHref}/>
        <Stat title="COD awaiting collection" value={money(codAwaitingCollection._sum.amount)} hint={`${count(codAwaitingCollection._count._all)} COD payments not yet marked collected`} href={orderHref}/>
        <Stat title="Suppliers" value={count(sellers)} hint="Active internal suppliers" href="/admin/sellers"/>
        <Stat title="Stock units" value={count(stockTotal)} hint="Units across active variants" href="/admin/products"/>

        <Stat title="Average order value" value={money(averageOrderValue)} hint={`Based on ${count(nonCancelledOrderCount)} non-cancelled orders`} href={orderHref}/>
        <Stat title="Repeat customer rate" value={identifiedCustomers ? `${repeatRate.toFixed(1)}%` : "Not available"} hint={`${count(repeatCustomers)} repeat buyers among ${count(identifiedCustomers)} identified buyers`} href="/admin/customers"/>
        <Stat title="Online gateway success rate" value={gatewaySuccessRate === null ? "Not available" : `${gatewaySuccessRate.toFixed(1)}%`} hint="Captured ÷ captured + failed gateway attempts" href={orderHref}/>
        <Stat title="Product views" value={count(productViews)} hint="Tracked product views in selected period" href="/admin/products"/>
        <Stat title="Abandoned carts" value={count(abandonedCarts)} hint="Carts with items untouched for 24h+ (not checked out)" href="/admin/customers"/>
      </div></section></DashboardWidget>

      <DashboardWidget id="trend"><section className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
        <Panel title="14-day performance" eyebrow="Visitors, orders and revenue · last 14 days">
          <div className="min-w-0"><TrendChart metrics={["traffic", "revenue"]} defaultMetric="traffic" rows={trendRows.map(({ label, visitors, orders, revenue }) => ({ label, visitors, orders, revenue }))} /></div>
          <p className="mt-3 text-[10px] text-[#777168]">Visitor counts only include sessions from visitors who accepted cookies. Best day: {trendBest.revenue > 0 ? `${trendBest.label} · ${money(trendBest.revenue)}` : "no revenue yet"}.</p>
        </Panel>
        <div className="grid content-start gap-3 sm:grid-cols-2">
          <Stat title="Visitors · 14 days" value={count(trendVisitTotal)} hint={`${changeText(trendVisitTotal, prevVisitCount)} · consent accepted only`} href="/admin/analytics"/>
          <Stat title="Orders · 14 days" value={count(trendOrderTotal)} hint={trendOrderTotal === 0 ? "No orders in the last 14 days" : `${changeText(trendOrderTotal, prevOrderCount)}`} href={orderHref}/>
          <Stat title="Visit-to-order rate" value={trendComparable ? `${((trendOrderTotal / trendVisitTotal) * 100).toFixed(1)}%` : "Not comparable"} hint={trendVisitTotal === 0 ? "No tracked visits in the last 14 days" : trendComparable ? "Orders ÷ visits in the same 14 days" : "Orders exceed tracked visits: some buyers declined cookies or ordered before tracking began"} href="/admin/analytics"/>
          <Stat title="Average order value" value={trendAov === null ? "No orders yet" : money(trendAov)} hint={trendAov === null ? "Appears once an order is placed" : `Revenue ${money(trendRevenueTotal)} over 14 days`} href={orderHref}/>
        </div>
      </section></DashboardWidget>

      <DashboardWidget id="pro"><section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Operations & growth · last 14 days unless stated</p>
          <ExportButtons filename={`jeeva-dashboard-${dateKey(new Date())}.csv`} rows={exportRows}/>
        </div>
        <section className="grid gap-5 xl:grid-cols-3">
          <Panel title="Conversion funnel" eyebrow="Where shoppers drop off">
            <div className="space-y-3">{funnel.map((stage, i) => { const prev = i ? (funnel[i - 1]?.value ?? 0) : 0; const rate = i && prev ? (stage.value / prev) * 100 : null; const top = funnel[0]?.value ?? 0; const width = top ? Math.max(stage.value ? 3 : 0, (stage.value / top) * 100) : 0; return <div key={stage.label}><div className="mb-1 flex justify-between text-xs"><span className="text-[#E7DCCB]">{stage.label}</span><span className="tabular-nums text-[#D9BD8D]">{count(stage.value)}</span></div><div className="h-2 w-full bg-white/5"><div className="h-2 bg-gradient-to-r from-[#8C7B63] to-[#D4AF72]" style={{ width: `${width}%` }} /></div><div className="mt-1 flex justify-between text-[10px] text-[#777168]"><span>{stage.note}</span><span>{i === 0 ? "Start" : rate === null ? "No data" : `${rate.toFixed(1)}% of previous`}</span></div></div>; })}</div>
            <p className="mt-3 text-[10px] text-[#777168]">Visitors include guests, while product views and carts are signed-in only, so step rates are indicative.</p>
          </Panel>
          <Panel title="Dispatch & returns" eyebrow="Operations SLA · all sellers">
            <div className="space-y-3">
              <div className="flex justify-between border-b border-white/10 pb-2 text-sm"><span className="text-[#E7DCCB]">Orders unconfirmed over 24h</span><span className={awaitingConfirm ? "text-amber-300" : "text-[#E7DCCB]"}>{count(awaitingConfirm)}</span></div>
              <div className="flex justify-between border-b border-white/10 pb-2 text-sm"><span className="text-[#E7DCCB]">Shipments not dispatched after 48h</span><span className={overdueTotal ? "text-amber-300" : "text-[#E7DCCB]"}>{count(overdueTotal)}</span></div>
              <div className="flex justify-between border-b border-white/10 pb-2 text-sm"><span className="text-[#E7DCCB]">Average dispatch time (30 days)</span><span>{avgDispatchHours === null ? "No dispatches yet" : `${avgDispatchHours.toFixed(1)} hrs`}</span></div>
              <div className="flex justify-between border-b border-white/10 pb-2 text-sm"><span className="text-[#E7DCCB]">Return rate</span><span>{returnRate === null ? "No orders yet" : `${returnRate.toFixed(1)}%`}</span></div>
              <div className="flex justify-between text-sm"><span className="text-[#E7DCCB]">Refund amount created</span><span>{money(refundTotal)}</span></div>
            </div>
          </Panel>
          <Panel title="Traffic sources" eyebrow="Where visitors came from">
            <BarList rows={sourceRows} total={Math.max(1, ...sourceRows.map((row) => row.value))}/>
            <p className="mt-3 text-[10px] text-[#777168]">Source is captured for new sessions only, so older visits show as unknown.</p>
          </Panel>
        </section>
        <Panel title="Seller performance" eyebrow="Multi-vendor · dispatch delays are live; returns cover 14 days, dispatch average 30 days">
          <div className="grid gap-6 xl:grid-cols-[minmax(0,20rem)_1fr]">
            <div>
              {sellerShareTotal ? <>
                <PaymentMethodDonut rows={sellerShareRows} total={sellerShareTotal}/>
                <div className="mt-4 space-y-2">{sellerShareRows.map((row) => <div key={row.name} className="flex items-center justify-between gap-3 text-xs"><span className="truncate text-[#D6CFC4]">{row.name}</span><span className="shrink-0 tabular-nums text-[#D9BD8D]">{((row.value / sellerShareTotal) * 100).toFixed(1)}% · {money(row.value)}</span></div>)}</div>
              </> : <p className="text-sm text-[#777168]">No delivered seller sales in this period.</p>}
              <p className="mt-3 text-[10px] text-[#777168]">Top 5 sellers by delivered value in the selected period. Commission and payouts are not shown here.</p>
            </div>
            <div>
          {sellerRows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead className="text-[9px] uppercase tracking-wider text-[#B99A68]"><tr><th className="pb-3">Seller</th><th className="pb-3 text-right">Overdue dispatch</th><th className="pb-3 text-right">Avg dispatch</th><th className="pb-3 text-right">Returns</th></tr></thead><tbody>{sellerRows.map((row) => <tr key={row.key} className="border-t border-white/10"><td className="py-3 text-[#E7DCCB]">{row.name}</td><td className={`py-3 text-right tabular-nums ${row.overdue ? "text-amber-300" : "text-[#A7A198]"}`}>{count(row.overdue)}</td><td className="py-3 text-right tabular-nums text-[#A7A198]">{row.avgHours === null ? "—" : `${row.avgHours.toFixed(1)} hrs`}</td><td className="py-3 text-right tabular-nums text-[#A7A198]">{count(row.returns)}</td></tr>)}</tbody></table></div> : <p className="text-sm text-[#777168]">No seller shipments or returns in this period.</p>}</div>
          </div>
        </Panel>
      </section></DashboardWidget>

      <DashboardWidget id="sales"><section className="grid gap-5 xl:grid-cols-3">
        <Panel title="Sales trend" eyebrow="Captured revenue · last 7 days"><div className="min-w-0"><TrendChart metrics={["revenue"]} defaultMetric="revenue" rows={trendRows.slice(-7).map(({ label, visitors, orders, revenue }) => ({ label, visitors, orders, revenue }))} /></div></Panel>
        <Panel title="Order status" eyebrow="Selected period"><BarList rows={statusRows} total={maxStatus}/></Panel>
        <Panel title="Payment methods" eyebrow="Verified collected amount"><PaymentMethodDonut rows={methodRows} total={methodTotal}/><div className="space-y-3">{methodRows.length ? methodRows.map((row) => <div key={row.name} className="flex items-center justify-between border-b border-white/10 pb-2 text-sm"><span className="text-[#D6CFC4]">{row.name}</span><span className="tabular-nums text-[#D9BD8D]">{money(row.value)}</span></div>) : <p className="text-sm text-[#777168]">No verified payment records in this period.</p>}<p className="text-xs text-[#777168]">Total {money(methodTotal)}</p></div></Panel>
      </section></DashboardWidget>

      <DashboardWidget id="insights"><section className="grid gap-5 xl:grid-cols-2">
        <Panel title="Smart business signals" eyebrow="Transparent rules · selected period">
          <div className="space-y-3">
            <div className="border-b border-white/10 pb-3"><p className="text-sm text-[#E7DCCB]">{revenueChange === null ? "Revenue comparison unavailable" : `Online captured revenue ${revenueChange >= 0 ? "increased" : "decreased"} ${Math.abs(revenueChange).toFixed(1)}%`}</p><p className="mt-1 text-[10px] text-[#777168]">{previousFrom && previousTo ? `Compared with the immediately preceding ${Math.round((previousTo.getTime() - previousFrom.getTime()) / 86400000)}-day period` : "Choose a bounded reporting period to compare."}</p></div>
            <div className="border-b border-white/10 pb-3"><p className="text-sm text-[#E7DCCB]">{lowVariants.length + outVariants.length ? `${count(lowVariants.length + outVariants.length)} variants need stock attention` : "No low-stock or out-of-stock variants detected"}</p><p className="mt-1 text-[10px] text-[#777168]">Based on active variant thresholds.</p></div>
            <div className="border-b border-white/10 pb-3"><p className="text-sm text-[#E7DCCB]">30-day online sales run-rate: {money(thirtyDayRunRate)}</p><p className="mt-1 text-[10px] text-[#777168]">Simple 7-day average × 30; a planning estimate, not a predictive guarantee.</p></div>
            <div><p className="text-sm text-[#E7DCCB]">{delayedShipments ? `${count(delayedShipments)} shipments are past estimated delivery` : "No overdue shipments detected"}</p><p className="mt-1 text-[10px] text-[#777168]">Only non-terminal shipment statuses are included.</p></div>
          </div>
        </Panel>
        <Panel title="Customer demand signals" eyebrow="Searches with zero results">
          {missedSearchTerms.length ? <div className="space-y-3">{missedSearchTerms.map(([query, total]) => <div key={query} className="flex items-center justify-between gap-3 border-b border-white/10 pb-2"><span className="truncate text-sm text-[#D6CFC4]">{query}</span><span className="shrink-0 text-xs text-[#D9BD8D]">{count(total)} searches</span></div>)}</div> : <p className="text-sm text-[#777168]">No zero-result search terms recorded in the latest 150 searches for this period.</p>}
          <p className="mt-3 text-[10px] text-[#777168]">Use these terms to identify missing catalogue opportunities; search volume is not a sales forecast.</p>
        </Panel>
      </section></DashboardWidget>

      <DashboardWidget id="products"><section className="grid gap-5 xl:grid-cols-2">
        <Panel title="Top-selling products" eyebrow="By units ordered" href="/admin/products"><div className="space-y-3">{topItems.length ? topItems.slice(0, 5).map((item) => { const product = productMap.get(item.productId); return <div key={item.productId} className="flex items-center justify-between gap-3 border-b border-white/10 pb-3"><div className="min-w-0"><p className="truncate text-sm text-[#E7DCCB]">{product?.title ?? "Product"}</p><p className="text-[10px] text-[#777168]">{product?.category.name ?? "Uncategorised"}</p></div><div className="text-right"><p className="text-sm text-[#D9BD8D]">{count(item._sum.quantity ?? 0)} units</p><p className="text-[10px] text-[#777168]">{money(item._sum.lineTotal)}</p></div></div>}) : <p className="text-sm text-[#777168]">No product sales in this period.</p>}</div></Panel>
        <Panel title="Top categories" eyebrow="Units sold across recorded product groups"><BarList rows={topCategories} total={Math.max(1, ...topCategories.map((x) => x.value))}/></Panel>
      </section></DashboardWidget>

      <DashboardWidget id="orders"><section className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Panel title="Recent orders" eyebrow="Latest orders in selected period" href={orderHref}><div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-xs"><thead className="text-[9px] uppercase tracking-wider text-[#B99A68]"><tr><th className="pb-3">Order</th><th className="pb-3">Customer</th><th className="pb-3">Date</th><th className="pb-3">Status</th><th className="pb-3 text-right">Total</th></tr></thead><tbody>{recentOrders.map((order) => <tr key={order.id} className="border-t border-white/10"><td className="py-3"><Link className="text-[#E7C990] underline-offset-4 hover:underline" href={`/admin/orders/${order.id}`}>{order.orderNumber}</Link></td><td className="py-3 text-[#C5BFB5]">{order.email}</td><td className="py-3 text-[#A7A198]">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(order.placedAt)}</td><td className="py-3 text-[#D9BD8D]">{label(order.status)}</td><td className="py-3 text-right tabular-nums">{money(order.grandTotal)}</td></tr>)}{!recentOrders.length && <tr><td colSpan={5} className="py-8 text-center text-[#777168]">No orders in this period.</td></tr>}</tbody></table></div></Panel>
        <Panel title="Action centre" eyebrow="Items requiring owner attention"><div className="space-y-2">{[...alerts].sort((a, b) => b.value - a.value).map((alert) => <Link key={alert.title} href={alert.href} className="flex items-center justify-between gap-3 border-b border-white/10 py-2.5"><div><p className="text-sm text-[#E7DCCB]">{alert.title}</p><p className="text-[10px] text-[#777168]">{alert.detail}</p></div><span className={`min-w-8 text-right text-lg tabular-nums ${alert.value ? "text-[#E7C990]" : "text-[#777168]"}`}>{count(alert.value)}</span></Link>)}</div></Panel>
      </section></DashboardWidget>

      <DashboardWidget id="marketing"><section className="grid gap-5 xl:grid-cols-2">
        <Panel title="Supplier performance" eyebrow="Delivered order items · selected period">
          <div className="space-y-3">{topSupplierSales.length ? topSupplierSales.map((entry) => { const seller = entry.sellerId ? supplierMap.get(entry.sellerId) : null; return <div key={entry.sellerId ?? "unknown"} className="flex items-center justify-between gap-3 border-b border-white/10 pb-2"><div className="min-w-0"><p className="truncate text-sm text-[#D6CFC4]">{seller?.businessName || seller?.name || "Unmapped supplier"}</p><p className="text-[10px] text-[#777168]">{count(entry._sum.quantity ?? 0)} delivered units</p></div><p className="shrink-0 text-sm text-[#D9BD8D]">{money(entry._sum.lineTotal)}</p></div>}) : <p className="text-sm text-[#777168]">No delivered supplier-linked items in this period.</p>}</div>
          <p className="mt-3 text-[10px] text-[#777168]">Delivered item value only; this is not supplier payable or profit. Settlement is shown separately from posted ledger records.</p>
        </Panel>
        <Panel title="Catalogue opportunities" eyebrow="Active products with no recorded paid sales for 30+ days">
          <div className="space-y-3">{dormantProducts.length ? dormantProducts.map((product) => <div key={product.id} className="flex items-center justify-between gap-3 border-b border-white/10 pb-2"><span className="truncate text-sm text-[#D6CFC4]">{product.title}</span><span className="shrink-0 text-[10px] text-[#777168]">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(product.createdAt)}</span></div>) : <p className="text-sm text-[#777168]">No older active products with zero recorded paid sales were found.</p>}</div>
          <p className="mt-3 text-[10px] text-[#777168]">Uses the product sales counter; review stock and merchandising before changing prices or pausing a product.</p>
        </Panel>
        <Panel title="Marketing & audience" eyebrow="Recorded engagement">
          <div className="grid grid-cols-2 gap-3">
            <div className="border border-white/10 p-3"><p className="text-[10px] uppercase tracking-wider text-[#887B67]">Coupon redemptions</p><p className="mt-2 font-display text-2xl text-[#E7C990]">{count(couponRedemptions)}</p><p className="mt-1 text-[10px] text-[#777168]">Selected period</p></div>
            <div className="border border-white/10 p-3"><p className="text-[10px] uppercase tracking-wider text-[#887B67]">Confirmed subscribers</p><p className="mt-2 font-display text-2xl text-[#E7C990]">{count(activeNewsletterSubscribers)}</p><p className="mt-1 text-[10px] text-[#777168]">Not unsubscribed</p></div>
          </div>
          <p className="mt-3 text-[10px] text-[#777168]">Ad spend, campaign attribution and ROAS are not estimated unless an ad platform is connected and its data is imported.</p>
        </Panel>
        <Panel title="System & security health" eyebrow="Operational monitoring">
          <div className="space-y-3">
            {[
              { name: "Failed notifications", value: failedNotifications, href: "/admin/notifications" },
              { name: "Failed background jobs", value: failedJobs, href: "/admin/operations" },
              { name: "Webhook events with errors", value: webhookErrors, href: "/admin/readiness" },
            ].map((item) => <Link key={item.name} href={item.href} className="flex items-center justify-between border-b border-white/10 pb-2"><span className="text-sm text-[#D6CFC4]">{item.name}</span><span className={item.value ? "text-[#E7C990]" : "text-[#777168]"}>{count(item.value)}</span></Link>)}
            <p className="text-[10px] text-[#777168]">This reports application records; it does not verify external uptime, server CPU, database backups or provider account health.</p>
          </div>
        </Panel>
      </section></DashboardWidget>

      <DashboardWidget id="audit"><section className="grid gap-5 xl:grid-cols-2">
        <Panel title="Admin audit trail" eyebrow="Latest recorded changes">
          <div className="space-y-3">{recentAuditLogs.length ? recentAuditLogs.map((item) => <div key={item.id} className="flex justify-between gap-3 border-b border-white/10 pb-2"><div className="min-w-0"><p className="text-sm text-[#D6CFC4]">{label(item.action)} · {item.entity === "OrderAutomationRule" ? "Shipping automation" : label(item.entity)}</p><p className="truncate text-[10px] text-[#777168]">{item.actor?.name || item.actor?.email || "System"} · {item.entityId}</p></div><time className="shrink-0 text-[10px] text-[#777168]">{formatDate(item.createdAt)}</time></div>) : <p className="text-sm text-[#777168]">No audit events recorded.</p>}</div>
        </Panel>
        <Panel title="Recent activity" eyebrow="Order status history"><div className="space-y-3">{recentActivity.length ? recentActivity.map((item) => <div key={item.id} className="flex justify-between gap-3 border-b border-white/10 pb-2"><div><p className="text-sm text-[#D6CFC4]">{item.order.orderNumber} · {label(item.status)}</p><p className="text-[10px] text-[#777168]">{item.note || "Status updated"}</p></div><time className="shrink-0 text-[10px] text-[#777168]">{formatDate(item.createdAt)}</time></div>) : <p className="text-sm text-[#777168]">No activity recorded.</p>}</div></Panel>
      </section></DashboardWidget>
      </DashboardCustomizer>

      <footer className="border-t border-[#B99A68]/15 pt-5 text-[10px] leading-5 text-[#716B62]">JEEVA private administration · Financial values are based on recorded payment/refund data. Supplier cost, shipping deduction and commission must be reconciled before profit or payable is reported. Supplier identity and pickup information remain internal to admin.</footer>
    </div>
  </main>;
}
