import Link from "next/link";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import { DashboardCustomizer, DashboardWidget } from "@/components/admin/DashboardCustomizer";
import IdleLogoutToggle from "@/components/admin/IdleLogoutToggle";
import DashboardRefresh from "@/components/admin/DashboardRefresh";
import TrendChart from "@/components/admin/TrendChart";
import ExportButtons from "@/components/admin/ExportButtons";
import DashboardLazySection from "@/components/admin/DashboardLazySection";
import { cached } from "@/lib/admin-dashboard-cache";

export type DashboardQuery = { range?: string; from?: string; to?: string };
/** Sections below the fold: rendered on their own, only when scrolled into view. */
export const LAZY_SECTIONS = ["marketplace", "trend", "pro", "sales", "insights", "products", "orders", "marketing", "audit"] as const;
export type LazySectionId = (typeof LAZY_SECTIONS)[number];
export const dashboardCacheKey = (q: DashboardQuery) => `dash|${q.range ?? ""}|${q.from ?? ""}|${q.to ?? ""}`;

type RangeKey = "today" | "yesterday" | "7d" | "30d" | "month" | "last-month" | "all";
const rangeLabels: Record<RangeKey, string> = {
  today: "Today", yesterday: "Yesterday", "7d": "7 Days", "30d": "30 Days",
  month: "This Month", "last-month": "Last Month", all: "All Time",
};
const money = (value: { toString(): string } | number | null | undefined) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value?.toString() ?? 0));
const count = (value: number) => value.toLocaleString("en-IN");
const plural = (value: number, one: string, many = `${one}s`) => `${value.toLocaleString("en-IN")} ${value === 1 ? one : many}`;
/** Order status → signal colour: green done, amber waiting, red problem, ink for in-progress. */
const statusTone = (status: string) =>
  /CANCEL|FAIL|EXCEPTION|RETURN|REFUND|RTO|LOST/.test(status) ? "border-alert/40 text-alert"
    : /PENDING|HOLD|AWAIT/.test(status) ? "border-warn/40 text-warn"
    : /DELIVERED|COMPLETED|PAID|CONFIRMED/.test(status) && !/PENDING/.test(status) ? "border-ok/40 text-ok"
    : "border-[#0A0A0A]/25 text-[#333333]";
const label = (value: string) => value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
function dateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
function statusMap_get(rows: { status: string; _count: { _all: number } }[], status: string) { return rows.find((row) => row.status === status)?._count._all ?? 0; }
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
type Tone = "ok" | "warn" | "alert";
const TONE_STYLE: Record<Tone, { bar: string; text: string; chip: string; label: string }> = {
  ok: { bar: "bg-ok", text: "text-ok", chip: "bg-ok-soft text-ok", label: "Healthy" },
  warn: { bar: "bg-warn", text: "text-warn", chip: "bg-warn-soft text-warn", label: "Watch" },
  alert: { bar: "bg-alert", text: "text-alert", chip: "bg-alert-soft text-alert", label: "Action needed" },
};
function Stat({ title, value, hint, href, tone }: { title: string; value: string | number; hint: string; href: string; accent?: boolean; tone?: Tone }) {
  const style = tone ? TONE_STYLE[tone] : null;
  return <Link href={href} className="group relative overflow-hidden rounded-[14px] border border-[#0A0A0A]/10 bg-[#FFFFFF] p-4 pl-5 shadow-[0_1px_0_rgba(0,0,0,0.04)] transition duration-200 hover:-translate-y-0.5 hover:border-[#0A0A0A]/30 hover:shadow-[0_14px_30px_-18px_rgba(0,0,0,0.35)]">
    <span aria-hidden="true" className={`absolute inset-y-3 left-0 w-[3px] rounded-r-full ${style ? style.bar : "bg-[#0A0A0A]/10"}`} />
    <div className="flex items-start justify-between gap-2">
      <p className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">{title}</p>
      {style && <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.12em] ${style.chip}`}><span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${style.bar} ${tone === "alert" ? "animate-pulse" : ""}`} />{style.label}</span>}
    </div>
    <p className={`mt-2 break-words font-display text-2xl tabular-nums ${style && tone !== "ok" ? style.text : "text-[#0A0A0A]"}`}>{value}</p>
    <p className="mt-2 text-[11px] text-[#8A8A8A]">{hint}</p>
  </Link>;
}
const trendTone = (now: number, before: number): Tone | undefined => (before > 0 ? (now >= before ? "ok" : "alert") : undefined);
function barColor(name: string, signal: boolean) {
  if (!signal) return "bg-[#0A0A0A]";
  const n = name.toLowerCase();
  if (/cancel|fail|exception|return|refund|rto|lost/.test(n)) return "bg-alert";
  if (/pending|hold|await/.test(n)) return "bg-warn";
  if (/deliver|complete|paid|confirmed/.test(n) && !/pending/.test(n)) return "bg-ok";
  return "bg-[#0A0A0A]";
}
function BarList({ rows, total, signal = false }: { rows: { name: string; value: number }[]; total: number; signal?: boolean }) {
  if (!rows.length) return <p className="py-5 text-sm text-[#8A8A8A]">No records in this period.</p>;
  return <div className="space-y-4">{rows.map((row) => <div key={row.name}>
    <div className="mb-1 flex justify-between gap-3 text-xs"><span className="text-[#333333]">{row.name}</span><span className="tabular-nums text-[#0A0A0A]">{count(row.value)}</span></div>
    <div className="h-1.5 overflow-hidden rounded-full bg-black/[0.07]"><div className={`h-full rounded-full ${barColor(row.name, signal)}`} style={{ width: `${Math.max(2, total ? (row.value / total) * 100 : 0)}%` }} /></div>
  </div>)}</div>;
}
function Panel({ title, eyebrow, children, href }: { title: string; eyebrow?: string; children: React.ReactNode; href?: string }) {
  return <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
    <div className="mb-4 flex items-end justify-between gap-3"><div>{eyebrow && <p className="mb-1 text-[9px] uppercase tracking-[0.2em] text-[#0A0A0A]">{eyebrow}</p>}<h2 className="font-display text-2xl">{title}</h2></div>{href && <Link href={href} className="text-xs text-[#0A0A0A] underline underline-offset-4">View all</Link>}</div>
    {children}
  </section>;
}

const DONUT_COLORS = ["#0A0A0A", "#1E7B4F", "#8A8A8A", "#B7791F", "#333333", "#C9C9C9"];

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
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#F0F0F0" strokeWidth={stroke} />
      {total > 0 && slices.map((row, index) => {
        const length = (row.value / total) * circumference;
        const segment = <circle key={row.name} cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={DONUT_COLORS[index % DONUT_COLORS.length]} strokeWidth={stroke} strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-offset} transform={`rotate(-90 ${size / 2} ${size / 2})`}><title>{`${row.name}: ${money(row.value)}`}</title></circle>;
        offset += length;
        return segment;
      })}
      <text x="50%" y="50%" textAnchor="middle" fill="#0A0A0A" fontSize="15" fontWeight="600">{total > 0 ? money(total) : "No data"}</text>
      <text x="50%" y="64%" textAnchor="middle" fill="#8A8A8A" fontSize="9">Verified total</text>
    </svg>
    <ul className="min-w-0 flex-1 space-y-2 text-xs">{slices.map((row, index) => <li key={row.name} className="flex items-center justify-between gap-3"><span className="flex min-w-0 items-center gap-2 text-[#333333]"><span className="inline-block h-2.5 w-2.5 shrink-0" style={{ background: DONUT_COLORS[index % DONUT_COLORS.length] }} /><span className="truncate">{row.name}</span></span><span className="shrink-0 tabular-nums text-[#0A0A0A]">{total ? ((row.value / total) * 100).toFixed(1) : "0.0"}%</span></li>)}</ul>
  </div>;
}

/**
 * The owner dashboard. mode "top" renders the page with the first screen filled in (period, attention,
 * brief, key metrics, right now) and a lazy placeholder for every lower section. Any other mode renders
 * just that one section; the browser asks for it when it scrolls into view. Query results are kept for
 * a short time per period (see admin-dashboard-cache) so the sections of one visit share one read.
 */
export async function renderDashboard(params: DashboardQuery, mode: "top" | LazySectionId) {
  const owner = await getOwnerSession();
  if (!owner) {
    if (mode !== "top") return null;
    // Signed-in staff go to their own home; everyone else to login.
    if (await getAdminSession()) redirect("/admin/staff-home");
    redirect("/admin/login?next=%2Fadmin");
  }
  const cacheKey = dashboardCacheKey(params);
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
  // Demo orders never count in owner figures (same rule as Payments and Finance).
  const orderWhere = { isDemo: false, ...(from || to ? { placedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) };
  const realOrder = { order: { isDemo: false } };
  // Money still expected: a cancelled order's unpaid attempt or COD will never be collected.
  const openOrder = { order: { isDemo: false, status: { not: "CANCELLED" as const } } };
  const paymentDateWhere = from || to ? { capturedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {};
  const period = rangeLabels[range];
  const nonCancelled = { notIn: ["CANCELLED"] as never[] };
  const periodDuration = from && to ? to.getTime() - from.getTime() : null;
  const previousFrom = periodDuration && from ? new Date(from.getTime() - periodDuration) : undefined;
  const previousTo = from;

  const [
    periodOrders, orderStatuses, captured, codCollected, pendingPayments, paymentStatuses,
    paymentMethods, customers, activeProducts, totalProducts, categories, sellers, unconfiguredSuppliers, actionablePayouts, codAwaitingCollection, variants,
    pendingRefunds, returnRequests, failedShipments, shipmentExceptions, pendingReviews,
    openTickets, failedNotifications, recentOrders, topItems, recentActivity,
    periodOrderValue, previousCaptured,
    gatewayStatuses, repeatCustomerGroups, productViews, recentSearches, couponRedemptions,
    activeNewsletterSubscribers, delayedShipments, failedJobs, webhookErrors, recentAuditLogs, dormantProducts,
  ] = await cached(cacheKey, "q1", () => Promise.all([
    db.order.count({ where: orderWhere }),
    db.order.groupBy({ by: ["status"], where: orderWhere, _count: { _all: true } }),
    db.payment.aggregate({ where: { status: "CAPTURED", ...realOrder, ...paymentDateWhere }, _sum: { amount: true }, _count: { _all: true } }),
    db.payment.aggregate({ where: { status: "COD_COLLECTED", ...realOrder, ...(from || to ? { capturedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) }, _sum: { amount: true }, _count: { _all: true } }),
    db.payment.aggregate({ where: { status: { in: ["CREATED", "PROCESSING"] }, provider: "RAZORPAY", ...openOrder }, _sum: { amount: true }, _count: { _all: true } }),
    db.payment.groupBy({ by: ["status"], where: { ...realOrder, ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) }, _count: { _all: true } }),
    db.payment.groupBy({ by: ["method"], where: { ...realOrder, OR: [
      { status: "CAPTURED", ...(from || to ? { capturedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) },
      { status: "COD_COLLECTED", ...(from || to ? { capturedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) },
    ] }, _sum: { amount: true }, _count: { _all: true } }),
    db.user.count({ where: { role: "CUSTOMER", isActive: true } }),
    db.product.count({ where: { status: "ACTIVE", deletedAt: null } }),
    db.product.count({ where: { deletedAt: null } }),
    db.category.count({ where: { isActive: true } }),
    db.seller.count({ where: { status: "ACTIVE" } }),
    db.seller.count({ where: { status: "ACTIVE", settlementMode: null } }),
    db.sellerPayout.aggregate({ where: { status: { in: ["DRAFT", "APPROVED", "PROCESSING"] } }, _sum: { amount: true }, _count: { _all: true } }),
    db.payment.aggregate({ where: { status: "COD_PENDING", ...openOrder }, _sum: { amount: true }, _count: { _all: true } }),
    db.productVariant.findMany({ where: { isActive: true, product: { status: "ACTIVE", deletedAt: null } }, select: { id: true, stock: true, lowStockThreshold: true, product: { select: { title: true, slug: true } } }, take: 10000 }),
    db.refund.aggregate({ where: { status: "PENDING", order: { isDemo: false } }, _sum: { amount: true }, _count: { _all: true } }),
    db.returnRequest.count({ where: { status: "REQUESTED" } }),
    db.shipment.count({ where: { status: { in: ["FAILED", "LOST", "DAMAGED"] } } }),
    db.shipment.count({ where: { status: { in: ["CREATED", "PICKED_UP"] }, trackingNumber: null, order: { isDemo: false, status: { not: "CANCELLED" } } } }),
    db.review.count({ where: { status: "PENDING" } }),
    db.supportTicket.count({ where: { status: { in: ["OPEN", "PENDING_CUSTOMER"] } } }),
    db.notification.count({ where: { audience: "OWNER", status: "FAILED" } }),
    db.order.findMany({ where: orderWhere, orderBy: { placedAt: "desc" }, take: 8, select: { id: true, orderNumber: true, email: true, status: true, grandTotal: true, placedAt: true, paymentMethodLabel: true, payments: { select: { status: true }, take: 1 } } }),
    db.orderItem.groupBy({ by: ["productId"], where: { order: { ...orderWhere, status: nonCancelled } }, _sum: { quantity: true, lineTotal: true }, orderBy: { _sum: { quantity: "desc" } }, take: 50 }),
    db.orderStatusHistory.findMany({ where: { order: { isDemo: false }, ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) }, orderBy: { createdAt: "desc" }, take: 8, select: { id: true, status: true, note: true, createdAt: true, order: { select: { orderNumber: true } } } }),
    db.order.aggregate({ where: { ...orderWhere, status: nonCancelled }, _sum: { grandTotal: true }, _count: { _all: true } }),
    db.payment.aggregate({ where: previousFrom && previousTo ? { status: "CAPTURED", ...realOrder, capturedAt: { gte: previousFrom, lt: previousTo } } : { id: "__no_previous_period__" }, _sum: { amount: true } }),
    db.payment.groupBy({ by: ["status"], where: { provider: "RAZORPAY", ...realOrder, ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}) }, _count: { _all: true } }),
    db.order.groupBy({ by: ["userId"], where: { ...orderWhere, userId: { not: null }, status: nonCancelled }, _count: { _all: true } }),
    db.productView.count({ where: from || to ? { viewedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {} }),
    db.searchLog.findMany({ where: from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}, orderBy: { createdAt: "desc" }, take: 150, select: { query: true, resultCount: true } }),
    db.couponRedemption.count({ where: from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {} }),
    db.newsletterSubscriber.count({ where: { confirmedAt: { not: null }, unsubscribedAt: null } }),
    db.shipment.count({ where: { estimatedDeliveryAt: { lt: new Date() }, status: { notIn: ["DELIVERED", "RETURNED_TO_SENDER", "RTO_DELIVERED", "FAILED", "LOST", "DAMAGED", "CANCELLED"] }, order: { isDemo: false, status: { not: "CANCELLED" } } } }),
    db.backgroundJob.count({ where: { status: "FAILED" } }),
    db.webhookEvent.count({ where: { error: { not: null } } }),
    db.auditLog.findMany({ where: from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}, orderBy: { createdAt: "desc" }, take: 6, select: { id: true, action: true, entity: true, entityId: true, createdAt: true, actor: { select: { name: true, email: true } } } }),
    db.product.findMany({ where: { status: "ACTIVE", deletedAt: null, salesCount: 0, createdAt: { lt: new Date(Date.now() - 30 * 86400000) } }, orderBy: { createdAt: "asc" }, take: 6, select: { id: true, title: true, createdAt: true } }),
  ]));

  const visitorsToday = await cached(cacheKey, "s1", () => db.visitorSession.count({ where: { startedAt: { gte: rangeFor("today").from } } }));
  const [openDisputes, openReports] = await cached(cacheKey, "q2", () => Promise.all([
    db.dispute.count({ where: { status: { in: ["OPEN", "SELLER_RESPONDED", "UNDER_REVIEW"] } } }),
    db.contentReport.count({ where: { status: "OPEN" } }),
  ]));
  // Live positions (not tied to the reporting period), marketplace queues and previous-period comparisons.
  const periodFilter = from || to ? { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } : undefined;
  const hasPrevious = Boolean(previousFrom && previousTo);
  const previousFilter = { gte: previousFrom ?? new Date(0), lt: previousTo ?? new Date(0) };
  const openDisputeStatuses = ["OPEN", "SELLER_RESPONDED", "UNDER_REVIEW"] as const;
  const [
    liveStatuses, refundsProcessed, newCustomers, prevOrderValue, prevCod, pendingApplications, pendingListings,
    sellerCancelRequests, sellerAcceptLate, activeSellerGroups, sellerSales, sellerOpenDisputes, codParcelsAwaitingRemittance,
  ] = await cached(cacheKey, "q3", () => Promise.all([
    db.order.groupBy({ by: ["status"], where: { isDemo: false, status: { in: ["ORDER_PLACED", "PENDING_CONFIRMATION", "CONFIRMED", "PROCESSING", "PACKING", "SHIPPED", "OUT_FOR_DELIVERY", "ON_HOLD", "EXCEPTION"] as never[] } }, _count: { _all: true } }),
    db.refund.aggregate({ where: { status: "PROCESSED", order: { isDemo: false }, ...(periodFilter ? { processedAt: periodFilter } : {}) }, _sum: { amount: true }, _count: { _all: true } }),
    db.user.count({ where: { role: "CUSTOMER", ...(periodFilter ? { createdAt: periodFilter } : {}) } }),
    hasPrevious ? db.order.aggregate({ where: { isDemo: false, status: nonCancelled, placedAt: previousFilter }, _sum: { grandTotal: true }, _count: { _all: true } }) : Promise.resolve(null),
    hasPrevious ? db.payment.aggregate({ where: { status: "COD_COLLECTED", ...realOrder, capturedAt: previousFilter }, _sum: { amount: true } }) : Promise.resolve(null),
    db.sellerApplication.count({ where: { status: "PENDING" } }),
    db.product.count({ where: { status: "PENDING_APPROVAL", deletedAt: null } }),
    db.sellerSubOrder.count({ where: { cancellationRequestedAt: { not: null }, status: { not: "CANCELLED" } } }),
    db.sellerSubOrder.count({ where: { status: "NEW", cancellationRequestedAt: null, createdAt: { lt: new Date(Date.now() - 86_400_000) }, order: { isDemo: false, status: { notIn: ["CANCELLED"] as never[] } } } }),
    db.sellerSubOrder.groupBy({ by: ["sellerId"], where: { order: { isDemo: false }, ...(periodFilter ? { createdAt: periodFilter } : {}) } }),
    db.orderItem.groupBy({ by: ["sellerId"], where: { sellerId: { not: null }, order: { ...orderWhere, status: nonCancelled } }, _sum: { lineTotal: true, quantity: true }, _count: { _all: true } }),
    db.dispute.groupBy({ by: ["sellerId"], where: { status: { in: [...openDisputeStatuses] }, sellerId: { not: null } }, _count: { _all: true } }),
    db.shipment.count({ where: { status: "DELIVERED", codRemittanceLine: null, order: { isDemo: false, payments: { some: { provider: "COD", status: "COD_PENDING" } } } } }),
  ]));
  const liveCount = (statuses: string[]) => liveStatuses.filter((row) => statuses.includes(row.status)).reduce((sum, row) => sum + row._count._all, 0);
  const awaitingConfirmationNow = liveCount(["ORDER_PLACED", "PENDING_CONFIRMATION"]);
  const toDispatchNow = liveCount(["CONFIRMED", "PROCESSING", "PACKING"]);
  const inTransitNow = liveCount(["SHIPPED", "OUT_FOR_DELIVERY"]);
  const blockedNow = liveCount(["ON_HOLD", "EXCEPTION"]);
  const periodGmv = Number(periodOrderValue._sum.grandTotal ?? 0);
  const previousGmv = prevOrderValue ? Number(prevOrderValue._sum.grandTotal ?? 0) : null;
  const previousOrders = prevOrderValue ? prevOrderValue._count._all : null;
  const previousCollected = hasPrevious ? Number(previousCaptured._sum.amount ?? 0) + Number(prevCod?._sum.amount ?? 0) : null;
  const delta = (current: number, previous: number | null) => {
    if (previous === null) return "";
    if (previous === 0) return current === 0 ? " · no change vs previous period" : " · new vs previous period";
    const pct = ((current - previous) / previous) * 100;
    return ` · ${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct).toFixed(0)}% vs previous period`;
  };
  const cancelledInPeriod = statusMap_get(orderStatuses, "CANCELLED");
  const cancellationRate = periodOrders ? (cancelledInPeriod / periodOrders) * 100 : null;
  const abandonedCartCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const abandonedCarts = await cached(cacheKey, "s2", () => db.cart.count({ where: { updatedAt: { lt: abandonedCartCutoff }, items: { some: { savedForLater: false } } } }));
  const statusMap = new Map(orderStatuses.map((x) => [x.status, x._count._all]));
  const statusRows = orderStatuses.map((x) => ({ name: label(x.status), value: x._count._all })).sort((a, b) => b.value - a.value);
  const lowVariants = variants.filter((v) => v.stock > 0 && v.stock <= v.lowStockThreshold);
  const outVariants = variants.filter((v) => v.stock <= 0);
  const alerts = [
    { title: "Low-stock variants", value: lowVariants.length, href: "/admin/inventory", detail: "At or below configured threshold" },
    { title: "Out-of-stock variants", value: outVariants.length, href: "/admin/inventory", detail: "Active product variants with no stock" },
    { title: "Pending refunds", value: pendingRefunds._count._all, href: "/admin/finance", detail: money(pendingRefunds._sum.amount) + " awaiting processing" },
    { title: "Open disputes", value: openDisputes, href: "/admin/disputes", detail: "Buyer problem reports waiting for a decision" },
    { title: "Seller applications", value: pendingApplications, href: "/admin/seller-applications", detail: "New sellers waiting for review" },
    { title: "Listings to approve", value: pendingListings, href: "/admin/seller-approvals", detail: "Seller products waiting to go live" },
    { title: "Seller cancel requests", value: sellerCancelRequests, href: "/admin/seller-cancellations", detail: "Sellers asking to cancel an order" },
    { title: "Late seller acceptance", value: sellerAcceptLate, href: "/admin/sla", detail: "Seller orders not accepted within 24 hours" },
    { title: "COD remittance due", value: codParcelsAwaitingRemittance, href: "/admin/finance/cod-remittances", detail: "Delivered COD parcels with no courier remittance yet" },
    { title: "Buyer reports", value: openReports, href: "/admin/moderation", detail: "Reported listings and reviews" },
    { title: "Supplier settlement setup", value: unconfiguredSuppliers, href: "/admin/sellers", detail: "Active suppliers need an owner-selected settlement policy" },
    { title: "Payouts awaiting action", value: actionablePayouts._count._all, href: "/admin/finance", detail: money(actionablePayouts._sum.amount) + " in draft / approval / processing — not marked paid" },
    { title: "Return requests", value: returnRequests, href: "/admin/returns", detail: "Awaiting owner review" },
    { title: "Shipment failures", value: failedShipments, href: "/admin/shipping", detail: "Carrier/fulfilment exceptions" },
    { title: "Parcels not booked", value: shipmentExceptions, href: "/admin/automation", detail: "Open orders whose parcel has no courier AWB yet" },
    { title: "Review approvals", value: pendingReviews, href: "/admin/moderation", detail: "Customer reviews awaiting moderation" },
    { title: "Support tickets", value: openTickets, href: "/admin/support", detail: "Open or awaiting customer response" },
    { title: "Late shipments", value: delayedShipments, href: "/admin/shipping", detail: "Past estimated delivery date and not in a terminal state" },
    { title: "Webhook errors", value: webhookErrors, href: "/admin/readiness", detail: "Provider events with recorded processing errors" },
  ];
  const attentionTotal = alerts.reduce((sum, alert) => sum + alert.value, 0);
  const attentionAreas = alerts.filter((alert) => alert.value > 0).length;
  const topProducts = await cached(cacheKey, "s3", () => db.product.findMany({ where: { id: { in: topItems.map((x) => x.productId) } }, select: { id: true, title: true, category: { select: { name: true } } } }));
  const productMap = new Map(topProducts.map((p) => [p.id, p]));
  const categoryTotals = new Map<string, number>();
  for (const item of topItems) {
    const category = productMap.get(item.productId)?.category.name ?? "Uncategorised";
    categoryTotals.set(category, (categoryTotals.get(category) ?? 0) + (item._sum.quantity ?? 0));
  }
  const topCategories = [...categoryTotals.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 5);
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
  const orderHref = "/admin/orders";
  const maxStatus = Math.max(1, ...statusRows.map((x) => x.value));
  const formatDate = (date: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(date);
  const rangeUrl = (key: RangeKey) => `/admin?range=${key}`;

  const awaitingConfirm = await cached(cacheKey, "s6", () => db.order.count({ where: { isDemo: false, status: { in: ["PENDING_CONFIRMATION", "ORDER_PLACED"] as never[] }, placedAt: { lt: new Date(Date.now() - 86400000) } } }));

  if (mode !== "top") {
  // Performance over the selected period, bucketed by IST hour (one day), day (up to ~3 months) or month.
  const tomorrowStart = new Date((rangeFor("today").from ?? new Date()).getTime() + 86400000);
  let periodStart = from;
  if (!periodStart) {
    const [firstOrder, firstVisit] = await cached(cacheKey, "q4", () => Promise.all([
      db.order.aggregate({ where: { isDemo: false }, _min: { placedAt: true } }),
      db.visitorSession.aggregate({ _min: { startedAt: true } }),
    ]));
    const first = [firstOrder._min.placedAt, firstVisit._min.startedAt].filter((d): d is Date => Boolean(d)).sort((a, b) => a.getTime() - b.getTime())[0];
    periodStart = localBoundary(dateKey(first ?? new Date()));
  }
  const periodEnd = to ?? tomorrowStart;
  const spanDays = Math.max(1, (periodEnd.getTime() - periodStart.getTime()) / 86400000);
  const bucket: "hour" | "day" | "month" = spanDays <= 1.01 ? "hour" : spanDays <= 92 ? "day" : "month";
  const bucketFormat = bucket === "hour" ? 'YYYY-MM-DD"T"HH24' : bucket === "day" ? "YYYY-MM-DD" : "YYYY-MM";
  const istKey = (column: Prisma.Sql) => Prisma.sql`to_char((${column} AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kolkata', ${bucketFormat})`;
  const bucketKeys: string[] = [];
  if (bucket === "hour") {
    for (let i = 0; i < 24; i += 1) bucketKeys.push(`${dateKey(periodStart)}T${String(i).padStart(2, "0")}`);
  } else if (bucket === "day") {
    for (let t = periodStart.getTime(); t < periodEnd.getTime(); t += 86400000) bucketKeys.push(dateKey(new Date(t + 43200000)));
  } else {
    let y = Number(dateKey(periodStart).slice(0, 4));
    let m = Number(dateKey(periodStart).slice(5, 7));
    const lastKey = dateKey(new Date(periodEnd.getTime() - 1)).slice(0, 7);
    for (let guard = 0; guard < 240; guard += 1) {
      const key = `${y}-${String(m).padStart(2, "0")}`;
      bucketKeys.push(key);
      if (key >= lastKey) break;
      m += 1;
      if (m > 12) { m = 1; y += 1; }
    }
  }
  const bucketLabel = (key: string) => {
    if (bucket === "hour") return `${key.slice(11, 13)}:00`;
    if (bucket === "day") return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" }).format(localBoundary(key));
    return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "short", year: "2-digit" }).format(localBoundary(`${key}-01`));
  };
  const [trendOrderRows, trendVisitRows, trendCollectedRows] = await cached(cacheKey, "q5", () => Promise.all([
    db.$queryRaw<{ k: string; orders: number; revenue: number }[]>`SELECT ${istKey(Prisma.sql`"placedAt"`)} AS k, COUNT(*)::int AS orders, COALESCE(SUM("grandTotal"), 0)::float AS revenue FROM "Order" WHERE "isDemo" = false AND "status" <> 'CANCELLED' AND "placedAt" >= ${periodStart} AND "placedAt" < ${periodEnd} GROUP BY 1`,
    db.$queryRaw<{ k: string; visitors: number }[]>`SELECT ${istKey(Prisma.sql`"startedAt"`)} AS k, COUNT(*)::int AS visitors FROM "VisitorSession" WHERE "startedAt" >= ${periodStart} AND "startedAt" < ${periodEnd} GROUP BY 1`,
    db.$queryRaw<{ k: string; amount: number }[]>`SELECT ${istKey(Prisma.sql`p."capturedAt"`)} AS k, COALESCE(SUM(p."amount"), 0)::float AS amount FROM "Payment" p JOIN "Order" o ON o."id" = p."orderId" WHERE o."isDemo" = false AND p."status" IN ('CAPTURED', 'COD_COLLECTED') AND p."capturedAt" >= ${periodStart} AND p."capturedAt" < ${periodEnd} GROUP BY 1`,
  ]));
  const trendMap = new Map(bucketKeys.map((key) => [key, { visitors: 0, orders: 0, revenue: 0, collected: 0 }]));
  for (const row of trendOrderRows) { const b = trendMap.get(row.k); if (b) { b.orders += Number(row.orders); b.revenue += Number(row.revenue); } }
  for (const row of trendVisitRows) { const b = trendMap.get(row.k); if (b) b.visitors += Number(row.visitors); }
  for (const row of trendCollectedRows) { const b = trendMap.get(row.k); if (b) b.collected += Number(row.amount); }
  const trendRows = bucketKeys.map((key) => ({ key, label: bucketLabel(key), ...(trendMap.get(key) ?? { visitors: 0, orders: 0, revenue: 0, collected: 0 }) }));
  const trendVisitTotal = trendRows.reduce((sum, row) => sum + row.visitors, 0);
  const trendOrderTotal = trendRows.reduce((sum, row) => sum + row.orders, 0);
  const trendRevenueTotal = trendRows.reduce((sum, row) => sum + row.revenue, 0);
  const trendAov = trendOrderTotal ? trendRevenueTotal / trendOrderTotal : null;
  const trendBest = trendRows.reduce((best, row) => (row.revenue > best.revenue ? row : best), { key: "", label: "", visitors: 0, orders: 0, revenue: 0, collected: 0 });
  const bucketWord = bucket === "hour" ? "hour" : bucket === "day" ? "day" : "month";
  const [prevOrderCount, prevVisitCount] = hasPrevious
    ? await cached(cacheKey, "q6", () => Promise.all([
      db.order.count({ where: { isDemo: false, placedAt: previousFilter, status: nonCancelled } }),
      db.visitorSession.count({ where: { startedAt: previousFilter } }),
    ]))
    : [null, null];
  const changeText = (current: number, previous: number | null) => {
    if (previous === null) return "No earlier period to compare";
    if (previous === 0) return current === 0 ? "No change vs previous period" : "New vs previous period";
    const pct = ((current - previous) / previous) * 100;
    return `${pct >= 0 ? "▲" : "▼"} ${Math.abs(pct).toFixed(0)}% vs previous period`;
  };
  // Run-rate: average collected per elapsed day of the period × 30 (planning estimate).
  const elapsedDays = Math.max(1, (Math.min(Date.now(), periodEnd.getTime()) - periodStart.getTime()) / 86400000);
  const thirtyDayRunRate = (grossCollected / elapsedDays) * 30;

  // Operations and funnel over the selected period; queue counts (24h / 48h) stay live.
  const nowMs = Date.now();
  const dayAgo = new Date(nowMs - 86400000);
  const twoDaysAgo = new Date(nowMs - 2 * 86400000);
  const inPeriod = { gte: periodStart, lt: periodEnd };
  const [returnCount, refundAgg, overdueShipments, recentShipments, returnItems, sourceGroups] = await cached(cacheKey, "q7", () => Promise.all([
    db.returnRequest.count({ where: { createdAt: inPeriod, orderItem: { order: { isDemo: false } } } }),
    db.refund.aggregate({ where: { createdAt: inPeriod, order: { isDemo: false } }, _sum: { amount: true } }),
    db.shipment.findMany({ where: { shippedAt: null, cancelledAt: null, status: { in: ["CREATED"] }, createdAt: { lt: twoDaysAgo }, order: { isDemo: false, status: { notIn: ["CANCELLED", "ON_HOLD"] as never[] } } }, select: { sellerId: true }, take: 2000 }),
    db.shipment.findMany({ where: { shippedAt: inPeriod, cancelledAt: null, order: { isDemo: false } }, select: { sellerId: true, shippedAt: true, order: { select: { placedAt: true } } }, take: 5000 }),
    db.returnRequest.findMany({ where: { createdAt: inPeriod, orderItem: { order: { isDemo: false } } }, select: { orderItem: { select: { sellerId: true } } }, take: 5000 }),
    db.visitorSession.groupBy({ by: ["source"], where: { startedAt: inPeriod }, _count: { _all: true } }),
  ]));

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
  const sellerNames = sellerIds.length ? await cached(cacheKey, "s4", () => db.seller.findMany({ where: { id: { in: sellerIds } }, select: { id: true, name: true, businessName: true } })) : [];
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
  const returnRate = nonCancelledOrderCount ? (returnCount / nonCancelledOrderCount) * 100 : null;
  const refundTotal = Number(refundAgg._sum.amount?.toString() ?? 0);

  const funnel = [
    { label: "Visitors", value: trendVisitTotal, note: "Cookies accepted" },
    { label: "Product views", value: productViews, note: "Signed-in shoppers" },
    { label: "Orders placed", value: periodOrders, note: "Checkout completed, any status" },
    { label: "Orders kept", value: nonCancelledOrderCount, note: "Not cancelled" },
  ];
  const sourceRows = sourceGroups
    .map((group) => ({ name: group.source || "Unknown (before tracking)", value: group._count._all }))
    .sort((a, b) => b.value - a.value);

  // One seller table: sales in the period, dispatch speed, overdue parcels, returns and open disputes.
  const salesBySeller = new Map(sellerSales.filter((row) => row.sellerId).map((row) => [row.sellerId as string, { value: Number(row._sum.lineTotal ?? 0), units: row._sum.quantity ?? 0 }]));
  const disputesBySeller = new Map(sellerOpenDisputes.map((row) => [row.sellerId as string, row._count._all]));
  const tableSellerIds = [...new Set([...salesBySeller.keys(), ...sellerIds, ...disputesBySeller.keys()])];
  const tableSellerNames = tableSellerIds.length ? await cached(cacheKey, "s5", () => db.seller.findMany({ where: { id: { in: tableSellerIds } }, select: { id: true, name: true, businessName: true } })) : [];
  const tableNameMap = new Map(tableSellerNames.map((seller) => [seller.id, seller.businessName || seller.name]));
  const opsBySeller = new Map(sellerRows.map((row) => [row.key, row]));
  const sellerTable = [
    ...tableSellerIds.map((id) => ({ key: id, name: tableNameMap.get(id) ?? "Seller", sales: salesBySeller.get(id)?.value ?? 0, units: salesBySeller.get(id)?.units ?? 0, ops: opsBySeller.get(id), disputes: disputesBySeller.get(id) ?? 0 })),
    ...(opsBySeller.has(ownerKey) ? [{ key: ownerKey, name: "JEEVA store (own stock)", sales: 0, units: 0, ops: opsBySeller.get(ownerKey), disputes: 0 }] : []),
  ].sort((a, b) => b.sales - a.sales || (b.ops?.overdue ?? 0) - (a.ops?.overdue ?? 0)).slice(0, 10);
  const marketplaceSales = [...salesBySeller.values()].reduce((sum, row) => sum + row.value, 0);

  const exportRows: (string | number)[][] = [
    ["Metric", "Value"],
    ["Period", `${period} (${dateKey(periodStart)} to ${dateKey(new Date(periodEnd.getTime() - 1))})`],
    ["Visitors", trendVisitTotal],
    ["Orders (not cancelled)", trendOrderTotal],
    ["Order value", trendRevenueTotal.toFixed(2)],
    ["Money collected", grossCollected.toFixed(2)],
    ["Average order value", trendAov === null ? "" : trendAov.toFixed(2)],
    ["Return rate %", returnRate === null ? "" : returnRate.toFixed(1)],
    ["Refund amount created", refundTotal.toFixed(2)],
    ["Orders unconfirmed over 24h", awaitingConfirm],
    ["Shipments not dispatched after 48h", overdueTotal],
    ["Average dispatch hours", avgDispatchHours === null ? "" : avgDispatchHours.toFixed(1)],
    [],
    [bucket === "hour" ? "Hour" : bucket === "day" ? "Date" : "Month", "Visitors", "Orders", "Order value", "Collected"],
    ...trendRows.map((row) => [row.label, row.visitors, row.orders, row.revenue.toFixed(2), row.collected.toFixed(2)]),
    [],
    ["Seller", "Overdue dispatch", "Avg dispatch hours", "Returns"],
    ...sellerRows.map((row) => [row.name, row.overdue, row.avgHours === null ? "" : row.avgHours.toFixed(1), row.returns]),
  ];

  // Orders can exceed tracked visits (cookies declined, or orders before tracking began), so a rate above 100% is not meaningful.
  const trendComparable = trendVisitTotal > 0 && trendOrderTotal <= trendVisitTotal;

  const sections: Record<LazySectionId, React.ReactNode> = {
    marketplace: <><section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2"><h2 className="font-display text-2xl">Marketplace</h2><Link href="/admin/marketplace" className="text-[10px] uppercase tracking-widest text-[#0A0A0A] hover:text-[#0A0A0A]">Full marketplace health →</Link></div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
          <Stat title="Active sellers" value={`${count(activeSellerGroups.length)} / ${count(sellers)}`} hint={`With orders in ${period.toLowerCase()} / approved`} href="/admin/seller-manage"/>
          <Stat title="Seller sales" value={money(marketplaceSales)} hint={`Seller items in ${period.toLowerCase()}`} href="/admin/marketplace"/>
          <Stat title="Applications" value={count(pendingApplications)} hint="Seller applications to review" href="/admin/seller-applications" accent={pendingApplications > 0}/>
          <Stat title="Listings to approve" value={count(pendingListings)} hint="Seller products awaiting approval" href="/admin/seller-approvals" accent={pendingListings > 0}/>
          <Stat title="Late acceptance" value={count(sellerAcceptLate)} hint={`Seller orders not accepted in 24h · ${count(sellerCancelRequests)} cancel requests`} href="/admin/sla" accent={sellerAcceptLate > 0}/>
          <Stat title="Open disputes" value={count(openDisputes)} hint={`${count(openReports)} buyer reports to moderate`} href="/admin/disputes" accent={openDisputes > 0}/>
        </div>
        <Panel title="Seller performance" eyebrow={`Sales, dispatch time and returns in ${period.toLowerCase()} · overdue dispatch and disputes live`}>
          {sellerTable.length ? <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-xs">
            <thead className="text-[9px] uppercase tracking-wider text-[#0A0A0A]"><tr><th className="pb-3">Sr. No.</th><th className="pb-3">Seller</th><th className="pb-3 text-right">Sales</th><th className="pb-3 text-right">Units</th><th className="pb-3 text-right">Overdue dispatch</th><th className="pb-3 text-right">Avg dispatch</th><th className="pb-3 text-right">Returns</th><th className="pb-3 text-right">Open disputes</th></tr></thead>
            <tbody>{sellerTable.map((row, index) => <tr key={row.key} className="border-t border-black/10">
              <td className="py-2.5 tabular-nums text-[#8A8A8A]">{index + 1}</td>
              <td className="py-2.5 text-[#0A0A0A]">{row.name}</td>
              <td className="py-2.5 text-right tabular-nums">{row.key === ownerKey ? "—" : money(row.sales)}</td>
              <td className="py-2.5 text-right tabular-nums">{row.key === ownerKey ? "—" : count(row.units)}</td>
              <td className={`py-2.5 text-right tabular-nums ${row.ops?.overdue ? "text-warn" : ""}`}>{count(row.ops?.overdue ?? 0)}</td>
              <td className="py-2.5 text-right tabular-nums">{row.ops?.avgHours == null ? "—" : `${row.ops.avgHours.toFixed(1)} h`}</td>
              <td className="py-2.5 text-right tabular-nums">{count(row.ops?.returns ?? 0)}</td>
              <td className={`py-2.5 text-right tabular-nums ${row.disputes ? "text-warn" : ""}`}>{count(row.disputes)}</td>
            </tr>)}</tbody>
          </table></div> : <p className="text-sm text-[#8A8A8A]">No seller activity yet.</p>}
          <p className="mt-3 text-[10px] text-[#8A8A8A]">Commission, bank details and payouts are not shown here. See Supplier settlements for payables.</p>
        </Panel>
      </section></>,
    trend: <><section className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
        <Panel title={`${period} performance`} eyebrow={`Visitors, orders and order value · per ${bucketWord}`}>
          <div className="min-w-0"><TrendChart caption={`${period}, per ${bucketWord}`} metrics={["traffic", "revenue"]} defaultMetric="traffic" rows={trendRows.map(({ label, visitors, orders, revenue }) => ({ label, visitors, orders, revenue }))} /></div>
          <p className="mt-3 text-[10px] text-[#8A8A8A]">Visitor counts only include sessions from visitors who accepted cookies. Order value counts every non-cancelled order, paid or not. Best {bucketWord}: {trendBest.revenue > 0 ? `${trendBest.label} · ${money(trendBest.revenue)}` : "no orders in this period"}.</p>
        </Panel>
        <div className="grid content-start gap-3 sm:grid-cols-2">
          <Stat title={`Visitors · ${period}`} value={count(trendVisitTotal)} hint={`${changeText(trendVisitTotal, prevVisitCount)} · consent accepted only`} href="/admin/analytics"/>
          <Stat title={`Orders · ${period}`} value={count(trendOrderTotal)} hint={trendOrderTotal === 0 ? "No orders in this period" : changeText(trendOrderTotal, prevOrderCount)} href={orderHref}/>
          <Stat title="Visit-to-order rate" value={trendComparable ? `${((trendOrderTotal / trendVisitTotal) * 100).toFixed(1)}%` : "Not comparable"} hint={trendVisitTotal === 0 ? "No tracked visits in this period" : trendComparable ? "Orders ÷ visits in the same period" : "Orders exceed tracked visits: some buyers declined cookies"} href="/admin/analytics"/>
          <Stat title={`Order value · ${period}`} value={money(trendRevenueTotal)} hint={trendAov === null ? "No orders in this period" : `Average ${money(trendAov)} per order`} href={orderHref}/>
        </div>
      </section></>,
    pro: <><section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Operations & growth · {period} unless marked live</p>
          <ExportButtons filename={`jeeva-dashboard-${dateKey(new Date())}.csv`} rows={exportRows}/>
        </div>
        <section className="grid gap-5 xl:grid-cols-3">
          <Panel title="Conversion funnel" eyebrow="Where shoppers drop off">
            <div className="space-y-3">{funnel.map((stage, i) => { const prev = i ? (funnel[i - 1]?.value ?? 0) : 0; const rate = i && prev ? (stage.value / prev) * 100 : null; const top = funnel[0]?.value ?? 0; const width = top ? Math.max(stage.value ? 3 : 0, (stage.value / top) * 100) : 0; return <div key={stage.label}><div className="mb-1 flex justify-between text-xs"><span className="text-[#0A0A0A]">{stage.label}</span><span className="tabular-nums text-[#0A0A0A]">{count(stage.value)}</span></div><div className="h-2 w-full bg-black/5"><div className="h-2 bg-gradient-to-r from-[#0A0A0A] to-[#0A0A0A]" style={{ width: `${width}%` }} /></div><div className="mt-1 flex justify-between text-[10px] text-[#8A8A8A]"><span>{stage.note}</span><span>{i === 0 ? "Start" : rate === null ? "No data" : `${rate.toFixed(1)}% of previous`}</span></div></div>; })}</div>
            <p className="mt-3 text-[10px] text-[#8A8A8A]">Visitors include guests who accepted cookies; product views are signed-in shoppers only, so step rates are indicative.</p>
          </Panel>
          <Panel title="Dispatch & returns" eyebrow="Operations SLA · all sellers">
            <div className="space-y-3">
              <div className="flex justify-between border-b border-black/10 pb-2 text-sm"><span className="text-[#0A0A0A]">Orders unconfirmed over 24h <span className="text-[9px] uppercase tracking-wider text-[#8A8A8A]">live</span></span><span className={awaitingConfirm ? "text-warn" : "text-[#0A0A0A]"}>{count(awaitingConfirm)}</span></div>
              <div className="flex justify-between border-b border-black/10 pb-2 text-sm"><span className="text-[#0A0A0A]">Shipments not dispatched after 48h <span className="text-[9px] uppercase tracking-wider text-[#8A8A8A]">live</span></span><span className={overdueTotal ? "text-warn" : "text-[#0A0A0A]"}>{count(overdueTotal)}</span></div>
              <div className="flex justify-between border-b border-black/10 pb-2 text-sm"><span className="text-[#0A0A0A]">Average dispatch time</span><span>{avgDispatchHours === null ? "No dispatches in this period" : `${avgDispatchHours.toFixed(1)} hrs`}</span></div>
              <div className="flex justify-between border-b border-black/10 pb-2 text-sm"><span className="text-[#0A0A0A]">Return rate</span><span>{returnRate === null ? "No orders in this period" : `${returnRate.toFixed(1)}%`}</span></div>
              <div className="flex justify-between text-sm"><span className="text-[#0A0A0A]">Refund amount created</span><span>{money(refundTotal)}</span></div>
            </div>
          </Panel>
          <Panel title="Traffic sources" eyebrow="Where visitors came from">
            <BarList rows={sourceRows} total={Math.max(1, ...sourceRows.map((row) => row.value))}/>
            <p className="mt-3 text-[10px] text-[#8A8A8A]">Source is captured for new sessions only, so older visits show as unknown.</p>
          </Panel>
        </section>
      </section></>,
    sales: <><section className="grid gap-5 xl:grid-cols-3">
        <Panel title="Money collected" eyebrow={`Online captured + COD collected · ${period} · per ${bucketWord}`}><div className="min-w-0"><TrendChart caption={`Money collected, ${period}, per ${bucketWord}`} metrics={["revenue"]} defaultMetric="revenue" rows={trendRows.map((row) => ({ label: row.label, visitors: 0, orders: 0, revenue: row.collected }))} /></div></Panel>
        <Panel title="Order status" eyebrow={`Orders placed · ${period}`}><BarList rows={statusRows} total={maxStatus} signal/></Panel>
        <Panel title="Payment methods" eyebrow={`Verified collected amount · ${period}`}><PaymentMethodDonut rows={methodRows} total={methodTotal}/><div className="space-y-3">{methodRows.length ? methodRows.map((row) => <div key={row.name} className="flex items-center justify-between border-b border-black/10 pb-2 text-sm"><span className="text-[#333333]">{row.name}</span><span className="tabular-nums text-[#0A0A0A]">{money(row.value)}</span></div>) : <p className="text-sm text-[#8A8A8A]">No verified payment records in this period.</p>}<p className="text-xs text-[#8A8A8A]">Total {money(methodTotal)}</p></div></Panel>
      </section></>,
    insights: <><section className="grid gap-5 xl:grid-cols-2">
        <Panel title="Smart business signals" eyebrow={`Transparent rules · ${period}`}>
          <div className="space-y-3">
            <div className="border-b border-black/10 pb-3"><p className="text-sm text-[#0A0A0A]">{revenueChange === null ? "Revenue comparison unavailable" : `Online captured revenue ${revenueChange >= 0 ? "increased" : "decreased"} ${Math.abs(revenueChange).toFixed(1)}%`}</p><p className="mt-1 text-[10px] text-[#8A8A8A]">{previousFrom && previousTo ? `Compared with the immediately preceding ${Math.round((previousTo.getTime() - previousFrom.getTime()) / 86400000)}-day period` : "Choose a bounded reporting period to compare."}</p></div>
            <div><p className="text-sm text-[#0A0A0A]">30-day collection run-rate: {money(thirtyDayRunRate)}</p><p className="mt-1 text-[10px] text-[#8A8A8A]">Average collected per day in {period.toLowerCase()} × 30; a planning estimate, not a predictive guarantee.</p></div>
          </div>
        </Panel>
        <Panel title="Customer demand signals" eyebrow={`Searches with zero results · ${period}`}>
          {missedSearchTerms.length ? <div className="space-y-3">{missedSearchTerms.map(([query, total]) => <div key={query} className="flex items-center justify-between gap-3 border-b border-black/10 pb-2"><span className="truncate text-sm text-[#333333]">{query}</span><span className="shrink-0 text-xs text-[#0A0A0A]">{count(total)} searches</span></div>)}</div> : <p className="text-sm text-[#8A8A8A]">No zero-result search terms recorded in the latest 150 searches for this period.</p>}
          <p className="mt-3 text-[10px] text-[#8A8A8A]">Use these terms to identify missing catalogue opportunities; search volume is not a sales forecast.</p>
        </Panel>
      </section></>,
    products: <><section className="grid gap-5 xl:grid-cols-2">
        <Panel title="Top-selling products" eyebrow={`By units ordered · ${period}`} href="/admin/products"><div className="space-y-3">{topItems.length ? topItems.slice(0, 5).map((item) => { const product = productMap.get(item.productId); return <div key={item.productId} className="flex items-center justify-between gap-3 border-b border-black/10 pb-3"><div className="min-w-0"><p className="truncate text-sm text-[#0A0A0A]">{product?.title ?? "Product"}</p><p className="text-[10px] text-[#8A8A8A]">{product?.category.name ?? "Uncategorised"}</p></div><div className="text-right"><p className="text-sm text-[#0A0A0A]">{count(item._sum.quantity ?? 0)} units</p><p className="text-[10px] text-[#8A8A8A]">{money(item._sum.lineTotal)}</p></div></div>}) : <p className="text-sm text-[#8A8A8A]">No product sales in this period.</p>}</div></Panel>
        <Panel title="Top categories" eyebrow={`Units ordered · ${period}`}><BarList rows={topCategories} total={Math.max(1, ...topCategories.map((x) => x.value))}/></Panel>
      </section></>,
    orders: <><section className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        <Panel title="Recent orders" eyebrow={`Latest orders · ${period}`} href={orderHref}><div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-xs"><thead className="text-[9px] uppercase tracking-wider text-[#0A0A0A]"><tr><th className="pb-3">Order</th><th className="pb-3">Customer</th><th className="pb-3">Date</th><th className="pb-3">Status</th><th className="pb-3 text-right">Total</th></tr></thead><tbody>{recentOrders.map((order) => <tr key={order.id} className="border-t border-black/10"><td className="py-3"><Link className="text-[#0A0A0A] underline-offset-4 hover:underline" href={`/admin/orders/${order.id}`}>{order.orderNumber}</Link></td><td className="py-3 text-[#333333]">{order.email}</td><td className="py-3 text-[#5C5C5C]">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(order.placedAt)}</td><td className="py-3"><span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider ${statusTone(order.status)}`}>{label(order.status)}</span></td><td className="py-3 text-right tabular-nums">{money(order.grandTotal)}</td></tr>)}{!recentOrders.length && <tr><td colSpan={5} className="py-8 text-center text-[#8A8A8A]">No orders in this period.</td></tr>}</tbody></table></div></Panel>
        <Panel title="Action centre" eyebrow="Live · not affected by the period">
          {alerts.some((alert) => alert.value > 0) ? <div className="space-y-1">{[...alerts].filter((alert) => alert.value > 0).sort((a, b) => b.value - a.value).map((alert) => (
            <Link key={alert.title} href={alert.href} className="flex items-center justify-between gap-3 border-b border-black/10 py-2.5 hover:bg-black/[0.03]">
              <div className="min-w-0"><p className="text-sm text-[#0A0A0A]">{alert.title}</p><p className="text-[10px] text-[#8A8A8A]">{alert.detail}</p></div>
              <span className="shrink-0 rounded-full bg-alert px-2.5 py-0.5 text-sm font-semibold tabular-nums text-white">{count(alert.value)}</span>
            </Link>
          ))}</div> : <p className="text-sm text-ok">Everything is handled.</p>}
          {alerts.some((alert) => alert.value === 0) && (
            <p className="mt-4 text-[10px] leading-5 text-[#8A8A8A]">All clear: {alerts.filter((alert) => alert.value === 0).map((alert) => alert.title.toLowerCase()).join(" · ")}.</p>
          )}
        </Panel>
      </section></>,
    marketing: <><section className="grid gap-5 xl:grid-cols-2">
        <Panel title="Catalogue opportunities" eyebrow="Live · active products with no paid sales for 30+ days">
          <div className="space-y-3">{dormantProducts.length ? dormantProducts.map((product) => <div key={product.id} className="flex items-center justify-between gap-3 border-b border-black/10 pb-2"><span className="truncate text-sm text-[#333333]">{product.title}</span><span className="shrink-0 text-[10px] text-[#8A8A8A]">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(product.createdAt)}</span></div>) : <p className="text-sm text-[#8A8A8A]">No older active products with zero recorded paid sales were found.</p>}</div>
          <p className="mt-3 text-[10px] text-[#8A8A8A]">Uses the product sales counter; review stock and merchandising before changing prices or pausing a product.</p>
        </Panel>
        <Panel title="Marketing & audience" eyebrow="Recorded engagement">
          <div className="grid grid-cols-2 gap-3">
            <div className="border border-black/10 p-3"><p className="text-[10px] uppercase tracking-wider text-[#8A8A8A]">Coupon redemptions</p><p className="mt-2 font-display text-2xl text-[#0A0A0A]">{count(couponRedemptions)}</p><p className="mt-1 text-[10px] text-[#8A8A8A]">{period}</p></div>
            <div className="border border-black/10 p-3"><p className="text-[10px] uppercase tracking-wider text-[#8A8A8A]">Confirmed subscribers</p><p className="mt-2 font-display text-2xl text-[#0A0A0A]">{count(activeNewsletterSubscribers)}</p><p className="mt-1 text-[10px] text-[#8A8A8A]">Not unsubscribed</p></div>
          </div>
          <p className="mt-3 text-[10px] text-[#8A8A8A]">Ad spend, campaign attribution and ROAS are not estimated unless an ad platform is connected and its data is imported.</p>
        </Panel>
        <Panel title="System & security health" eyebrow="Live · operational monitoring">
          <div className="space-y-3">
            {[
              { name: "Failed notifications", value: failedNotifications, href: "/admin/notifications" },
              { name: "Failed background jobs", value: failedJobs, href: "/admin/readiness" },
              { name: "Webhook events with errors", value: webhookErrors, href: "/admin/readiness" },
            ].map((item) => <Link key={item.name} href={item.href} className="flex items-center justify-between border-b border-black/10 pb-2"><span className="text-sm text-[#333333]">{item.name}</span><span className={item.value ? "text-[#0A0A0A]" : "text-[#8A8A8A]"}>{count(item.value)}</span></Link>)}
            <p className="text-[10px] text-[#8A8A8A]">This reports application records; it does not verify external uptime, server CPU, database backups or provider account health.</p>
          </div>
        </Panel>
      </section></>,
    audit: <><section className="grid gap-5 xl:grid-cols-2">
        <Panel title="Admin audit trail" eyebrow={`Latest changes · ${period}`}>
          <div className="space-y-3">{recentAuditLogs.length ? recentAuditLogs.map((item) => <div key={item.id} className="flex justify-between gap-3 border-b border-black/10 pb-2"><div className="min-w-0"><p className="text-sm text-[#333333]">{label(item.action)} · {item.entity === "OrderAutomationRule" ? "Shipping automation" : label(item.entity)}</p><p className="truncate text-[10px] text-[#8A8A8A]">{item.actor?.name || item.actor?.email || "System"} · {item.entityId}</p></div><time className="shrink-0 text-[10px] text-[#8A8A8A]">{formatDate(item.createdAt)}</time></div>) : <p className="text-sm text-[#8A8A8A]">No audit events recorded.</p>}</div>
        </Panel>
        <Panel title="Recent activity" eyebrow={`Order status history · ${period}`}><div className="space-y-3">{recentActivity.length ? recentActivity.map((item) => <div key={item.id} className="flex justify-between gap-3 border-b border-black/10 pb-2"><div><p className="text-sm text-[#333333]">{item.order.orderNumber} · {label(item.status)}</p><p className="text-[10px] text-[#8A8A8A]">{item.note || "Status updated"}</p></div><time className="shrink-0 text-[10px] text-[#8A8A8A]">{formatDate(item.createdAt)}</time></div>) : <p className="text-sm text-[#8A8A8A]">No activity recorded.</p>}</div></Panel>
      </section></>,
  };
  return sections[mode];
  }


  return <main className="min-h-screen bg-[#EFEFEF] text-[#0A0A0A]">
    <div className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div><p className="mb-2 text-[10px] uppercase tracking-[0.28em] text-[#0A0A0A]">JEEVA · Owner administration</p><h1 className="font-display text-4xl sm:text-5xl">Good day{owner.name ? `, ${owner.name.split(" ")[0]}` : ""}</h1><p className="mt-2 text-sm text-[#5C5C5C]">Live business snapshot · Updated {formatDate(new Date())}</p></div>
        <IdleLogoutToggle />
      </header>

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3"><div><p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Reporting period</p><p className="mt-1 text-sm text-[#5C5C5C]">{from ? formatDate(from) : "All recorded history"}{to ? ` — ${formatDate(new Date(to.getTime() - 1))}` : ""}</p></div><div className="flex flex-wrap gap-1">{(Object.keys(rangeLabels) as RangeKey[]).map((key) => <Link key={key} href={rangeUrl(key)} className={`border px-3 py-2 text-[11px] ${range === key ? "border-[#0A0A0A] bg-[#0A0A0A]/15 text-[#0A0A0A]" : "border-black/10 text-[#5C5C5C] hover:border-[#0A0A0A]/50"}`}>{rangeLabels[key]}</Link>)}</div></div>
        <form action="/admin" className="flex flex-wrap items-end gap-2"><input type="hidden" name="range" value="all"/><label className="text-[10px] text-[#5C5C5C]">From<input aria-label="From date" type="date" name="from" className="mt-1 block border border-black/15 bg-[#EFEFEF] px-3 py-2 text-xs text-[#333333]" defaultValue={params.from}/></label><label className="text-[10px] text-[#5C5C5C]">To<input aria-label="To date" type="date" name="to" className="mt-1 block border border-black/15 bg-[#EFEFEF] px-3 py-2 text-xs text-[#333333]" defaultValue={params.to}/></label><button className="bg-[#0A0A0A] px-4 py-2.5 text-xs font-semibold text-white">Apply custom range</button></form>
      </section>

      <section id="dashboard-top" aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 rounded-[14px] border px-4 py-3 text-sm ${attentionTotal ? "border-alert/30 bg-alert-soft text-alert" : "border-ok/30 bg-ok-soft text-ok"}`}>
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${attentionTotal ? "animate-pulse bg-alert" : "bg-ok"}`} />
          <span className="font-semibold">{attentionTotal ? `${plural(attentionTotal, "item")} need${attentionTotal === 1 ? "s" : ""} your attention across ${plural(attentionAreas, "area")}` : "Nothing needs your attention right now"}</span>
          {[...alerts].filter((alert) => alert.value > 0).sort((a, b) => b.value - a.value).slice(0, 4).map((alert) => (
            <Link key={alert.title} href={alert.href} className="rounded-full border border-alert/30 bg-white px-2.5 py-1 text-[11px] text-alert transition hover:bg-alert hover:text-white">{alert.title} · {count(alert.value)}</Link>
          ))}
        </div>
        <DashboardRefresh />
      </section>
      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Owner brief · {period}</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
          Order value {money(periodGmv)}{delta(periodGmv, previousGmv)} · collected {money(grossCollected)} · {plural(awaitingConfirmationNow, "order")} to confirm and {count(toDispatchNow)} to dispatch right now · {attentionTotal ? `${count(attentionTotal)} items across ${count(attentionAreas)} areas need attention` : "nothing needs attention right now"}.
        </p>
      </section>
      <DashboardCustomizer>
      <DashboardWidget id="metrics"><section id="dashboard-metrics" className="space-y-6">
        <div>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2"><h2 className="font-display text-2xl">Key metrics</h2><span className="text-[10px] uppercase tracking-widest text-[#8A8A8A]">{period} · changes with the period tabs</span></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat title="Order value (GMV)" value={money(periodGmv)} hint={`${plural(nonCancelledOrderCount, "non-cancelled order")}${delta(periodGmv, previousGmv)}`} href={orderHref} tone={trendTone(Number(periodGmv), Number(previousGmv)) ?? (Number(periodGmv) > 0 ? "ok" : undefined)}/>
            <Stat title="Money collected" value={money(grossCollected)} hint={`Online captured + COD collected${delta(grossCollected, previousCollected)}`} href="/admin/finance" tone={trendTone(Number(grossCollected), Number(previousCollected)) ?? (Number(grossCollected) > 0 ? "ok" : undefined)}/>
            <Stat title="Orders" value={count(nonCancelledOrderCount)} hint={`${count(periodOrders)} placed, ${count(cancelledInPeriod)} cancelled${delta(nonCancelledOrderCount, previousOrders)}`} href={orderHref}/>
            <Stat title="Average order value" value={nonCancelledOrderCount ? money(averageOrderValue) : "No orders"} hint="Order value ÷ non-cancelled orders" href={orderHref}/>
            <Stat title="Cancellation rate" value={cancellationRate === null ? "No orders" : `${cancellationRate.toFixed(1)}%`} hint={`${count(cancelledInPeriod)} of ${count(periodOrders)} orders placed`} href={`${orderHref}?status=CANCELLED`} tone={cancellationRate === null ? undefined : cancellationRate > 20 ? "alert" : cancellationRate > 8 ? "warn" : "ok"}/>
            <Stat title="Refunds processed" value={money(refundsProcessed._sum.amount)} hint={`${plural(refundsProcessed._count._all, "refund")} confirmed in the period`} href="/admin/returns" tone={refundsProcessed._count._all > 0 ? "warn" : undefined}/>
            <Stat title="New customers" value={count(newCustomers)} hint={`${count(customers)} active customer accounts in total`} href="/admin/customers"/>
            <Stat title="Online payment success" value={gatewaySuccessRate === null ? "No attempts" : `${gatewaySuccessRate.toFixed(1)}%`} hint="Captured ÷ (captured + failed) Razorpay attempts" href="/admin/payments" tone={gatewaySuccessRate === null ? undefined : gatewaySuccessRate < 85 ? "alert" : gatewaySuccessRate < 95 ? "warn" : "ok"}/>
          </div>
        </div>
        <div>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2"><h2 className="font-display text-2xl">Right now</h2><span className="text-[10px] uppercase tracking-widest text-[#8A8A8A]">Live position · not affected by the period</span></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat title="To confirm" value={count(awaitingConfirmationNow)} hint={awaitingConfirm ? `${count(awaitingConfirm)} waiting more than 24 hours` : "Placed, awaiting confirmation"} href={`${orderHref}?status=PENDING_CONFIRMATION`} tone={awaitingConfirm ? "alert" : awaitingConfirmationNow > 0 ? "warn" : "ok"}/>
            <Stat title="To dispatch" value={count(toDispatchNow)} hint={blockedNow ? `${count(blockedNow)} more on hold or with an exception` : "Confirmed, processing or packing"} href={`${orderHref}?status=CONFIRMED`} tone={blockedNow ? "alert" : toDispatchNow > 0 ? "warn" : "ok"}/>
            <Stat title="In transit" value={count(inTransitNow)} hint="Shipped or out for delivery" href="/admin/shipping"/>
            <Stat title="Visitors today" value={count(visitorsToday)} hint="Visits started today (cookies accepted)" href="/admin/analytics"/>
            <Stat title="Unpaid online checkouts" value={money(pendingPayments._sum.amount)} hint={`${plural(pendingPayments._count._all, "Razorpay attempt")} not completed on open orders`} href="/admin/payments?status=pending" tone={pendingPayments._count._all > 0 ? "warn" : undefined}/>
            <Stat title="COD to be collected" value={money(codAwaitingCollection._sum.amount)} hint={`${plural(codAwaitingCollection._count._all, "open COD order")} · ${plural(codParcelsAwaitingRemittance, "delivered parcel")} awaiting remittance`} href="/admin/finance/cod-remittances" tone={codParcelsAwaitingRemittance > 0 ? "warn" : undefined}/>
            <Stat title="Stock alerts" value={count(lowVariants.length + outVariants.length)} hint={`${count(outVariants.length)} out of stock · ${count(lowVariants.length)} low`} href="/admin/inventory" tone={outVariants.length > 0 ? "alert" : lowVariants.length > 0 ? "warn" : "ok"}/>
            <Stat title="Live catalogue" value={count(activeProducts)} hint={`${count(totalProducts)} products in total · ${count(abandonedCarts)} carts idle 24h+`} href="/admin/products"/>
          </div>
        </div>
      </section></DashboardWidget>

      <DashboardWidget id="marketplace"><DashboardLazySection id="marketplace" query={params} /></DashboardWidget>
      <DashboardWidget id="trend"><DashboardLazySection id="trend" query={params} /></DashboardWidget>
      <DashboardWidget id="pro"><DashboardLazySection id="pro" query={params} /></DashboardWidget>
      <DashboardWidget id="sales"><DashboardLazySection id="sales" query={params} /></DashboardWidget>
      <DashboardWidget id="insights"><DashboardLazySection id="insights" query={params} /></DashboardWidget>
      <DashboardWidget id="products"><DashboardLazySection id="products" query={params} /></DashboardWidget>
      <DashboardWidget id="orders"><DashboardLazySection id="orders" query={params} /></DashboardWidget>
      <DashboardWidget id="marketing"><DashboardLazySection id="marketing" query={params} /></DashboardWidget>
      <DashboardWidget id="audit"><DashboardLazySection id="audit" query={params} /></DashboardWidget>
      </DashboardCustomizer>

      <footer className="border-t border-[#0A0A0A]/15 pt-5 text-[10px] leading-5 text-[#8A8A8A]">JEEVA private administration · Financial values are based on recorded payment/refund data. Supplier cost, shipping deduction and commission must be reconciled before profit or payable is reported. Supplier identity and pickup information remain internal to admin.</footer>
    </div>
  </main>;
}
