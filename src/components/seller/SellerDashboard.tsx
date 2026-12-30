import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/customer-auth";
import { db } from "@/lib/db";
import { getSellerPortalSettings } from "@/lib/seller-portal-settings";
import { loadSellerDashboard, RANGE_OPTIONS } from "@/lib/seller-dashboard";
import { loadSellerRating, RATING_WINDOW_DAYS } from "@/lib/seller-rating";
import { Donut, LineChart } from "@/components/seller/SellerCharts";
import SellerJourney from "@/components/shop/SellerJourney";

const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
const dayLabel = (date: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" }).format(date);
const label = (value: string) => value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
const panel = "border border-[#B99A68]/20 bg-[#111110] p-5 transition duration-300 hover:border-[#B99A68]/40";
const card = "border border-[#B99A68]/20 bg-[#111110] p-5 transition duration-300 hover:-translate-y-1 hover:border-[#D9BD8D]/70 hover:bg-[#171512] hover:shadow-[0_18px_40px_-20px_rgba(231,201,144,0.55)]";

function Delta({ current, previous }: { current: number; previous: number }) {
  if (previous <= 0) return <span className="text-[#777168]">No earlier data to compare</span>;
  const change = ((current - previous) / previous) * 100;
  const up = change >= 0;
  return <span className={up ? "text-ok" : "text-alert"}>{up ? "▲" : "▼"} {Math.abs(change).toFixed(0)}% vs previous period</span>;
}

function Kpi({ label: title, value, footer, href }: { label: string; value: string; footer: React.ReactNode; href?: string }) {
  const body = (
    <>
      <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">{title}</p>
      <p className="mt-2 font-display text-2xl text-[#F5F0E7]">{value}</p>
      <p className="mt-2 text-[11px] text-[#777168]">{footer}</p>
    </>
  );
  return href ? <Link href={href} className={`${card} block`}>{body}</Link> : <div className={card}>{body}</div>;
}

function Bars({ rows, format }: { rows: { key: string; value: number; title?: string }[]; format: (value: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="flex h-44 items-end gap-1">
      {rows.map((row) => (
        <div key={row.key} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${row.title ?? row.key}: ${format(row.value)}`}>
          <div className="w-full bg-gradient-to-t from-[#8C7B63] to-[#D4AF72] transition duration-300 hover:brightness-125" style={{ height: `${Math.max(row.value ? 3 : 0, (row.value / max) * 100)}%` }} />
        </div>
      ))}
    </div>
  );
}

function HBar({ name, value, total, format }: { name: string; value: number; total: number; format: (value: number) => string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs"><span className="text-[#E7DCCB]">{name}</span><span className="tabular-nums text-[#A7A198]">{format(value)} · {pct}%</span></div>
      <div className="h-2 bg-white/5"><div className="h-2 bg-gradient-to-r from-[#8C7B63] to-[#D4AF72]" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

const STATUS_LABEL: Record<string, string> = { NEW: "Pending", ACCEPTED: "Processing", PACKED: "Processing", READY_TO_SHIP: "Ready to ship", CANCELLED: "Cancelled" };

export default async function SellerDashboard({ days }: { days: number }) {
  const customer = await getCustomerSession();
  if (!customer) redirect("/account/login?next=%2Fseller");
  const seller = await db.seller.findUnique({ where: { userId: customer.id }, select: { id: true, status: true } });
  if (!seller || seller.status !== "ACTIVE") {
    return <main className="mx-auto max-w-2xl px-5 py-20 text-[#F5F0E7]"><h1 className="font-display text-3xl">This account is not linked to a seller profile</h1></main>;
  }
  const portal = await getSellerPortalSettings();
  if (!portal.portalEnabled) {
    return <main className="mx-auto max-w-2xl px-5 py-20 text-[#F5F0E7]"><h1 className="font-display text-3xl">The seller portal is closed right now</h1></main>;
  }

  const range = (RANGE_OPTIONS as readonly number[]).includes(days) ? days : 30;
  const [data, rating, productStates] = await Promise.all([
    loadSellerDashboard(seller.id, range),
    loadSellerRating(seller.id),
    db.product.groupBy({ by: ["status"], where: { sellerId: seller.id, deletedAt: null }, _count: { _all: true } }),
  ]);
  // Products JEEVA sent back with a reason.
  const needsChanges = await db.product.count({ where: { sellerId: seller.id, deletedAt: null, status: "DRAFT", reviewNote: { not: null } } });
  const productCount = (status: string) => productStates.find((row) => row.status === status)?._count._all ?? 0;
  const liveProducts = productCount("ACTIVE");
  const reviewProducts = productCount("PENDING_APPROVAL");
  // The seller's to-do list for today: biggest, simplest actions first.
  const todo = [
    { count: data.kpis.pending, title: "Orders to accept", hint: "Accept within 24 hours", href: "/seller/orders", cta: "Accept now", urgent: true },
    { count: data.kpis.processing, title: "Orders to pack & dispatch", hint: "Pack and mark ready for pickup", href: "/seller/dispatch", cta: "Open dispatch", urgent: true },
    { count: needsChanges, title: "Products to fix", hint: "JEEVA sent them back with a reason", href: "/seller/approvals", cta: "See reasons", urgent: false },
    { count: data.kpis.lowStock, title: "Low stock", hint: "Add stock before it runs out", href: "/seller/inventory", cta: "Update stock", urgent: false },
  ].filter((item) => item.count > 0);
  const journeyStage = liveProducts > 0 ? "live" : reviewProducts > 0 ? "products-review" : "approved";
  const k = data.kpis;
  const recentOrdersRows = data.recentSubOrders;
  const statusTotal = data.orderStatus.reduce((s, r) => s + r.count, 0);
  const shortDay = (key: string) => dayLabel(new Date(`${key}T00:00:00+05:30`));
  const trendLabels = data.trend.labels.map(shortDay);
  const categoryTotal = data.categories.reduce((s, c) => s + c.revenue, 0);
  const bestTotal = data.bestSellers.reduce((s, b) => s + b.revenue, 0);

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Seller portal</p>
            <h1 className="mt-2 font-display text-4xl text-[#F5F0E7]">Dashboard</h1>
            <p className="mt-2 max-w-3xl text-sm text-[#A7A198]">Your sales, orders and earnings for the selected period. Commission rates and bank details are not shown.</p>
          </div>
          <span className="mt-8 inline-flex shrink-0 items-center gap-2 self-start border border-ok/50 bg-ok/10 px-4 py-2 text-[10px] uppercase tracking-[0.22em] text-ok">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-ok" />
            Approved seller
          </span>
        </div>

        <section aria-labelledby="seller-todo" className="border border-[#D4AF72]/30 bg-gradient-to-br from-[#17140F] to-[#0D0C0A] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="seller-todo" className="font-display text-2xl text-[#F5F0E7]">{todo.length ? "Your to-do today" : "All caught up"}</h2>
            <div className="flex flex-wrap gap-2">
              <Link href="/seller/products" className="rounded-full bg-[#D4AF72] px-5 py-2.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#090909] transition hover:bg-[#E7C990]">+ Add product</Link>
              <Link href="/seller/orders" className="rounded-full border border-[#D4AF72]/50 px-5 py-2.5 text-[10px] uppercase tracking-[0.18em] text-[#E7C990] transition hover:bg-[#D4AF72]/10">Orders</Link>
              <Link href="/seller/help" className="rounded-full border border-white/15 px-5 py-2.5 text-[10px] uppercase tracking-[0.18em] text-[#A7A198] transition hover:text-[#F5F0E7]">Help</Link>
            </div>
          </div>
          {todo.length ? (
            <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {todo.map((item) => (
                <li key={item.title}>
                  <Link href={item.href} className={`group flex h-full flex-col justify-between border p-4 transition hover:-translate-y-0.5 ${item.urgent ? "border-[#D4AF72]/60 bg-[#D4AF72]/[0.07] hover:border-[#E7C990]" : "border-[#B99A68]/25 bg-[#111110] hover:border-[#D9BD8D]/70"}`}>
                    <span>
                      <span className="font-display text-4xl text-[#E7C990]">{item.count}</span>
                      <span className="mt-1 block text-sm font-medium text-[#F5F0E7]">{item.title}</span>
                      <span className="mt-0.5 block text-[11px] text-[#A7A198]">{item.hint}</span>
                    </span>
                    <span className="mt-4 text-[10px] uppercase tracking-[0.18em] text-[#D9BD8D] group-hover:text-[#F5F0E7]">{item.cta} →</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-[#A7A198]">No orders waiting, no products to fix and stock looks fine. Add a new product to grow your sales.</p>
          )}
        </section>

        <section className="border border-[#B99A68]/20 bg-[#111110] px-5 pb-5 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Your JEEVA journey</p>
            <p className="text-[11px] text-[#A7A198]">
              {journeyStage === "live"
                ? `${liveProducts} product${liveProducts === 1 ? "" : "s"} live${reviewProducts ? ` · ${reviewProducts} waiting for review` : ""}`
                : journeyStage === "products-review"
                  ? `${reviewProducts} product${reviewProducts === 1 ? "" : "s"} waiting for JEEVA review`
                  : "Add your first product to go live"}
            </p>
          </div>
          <SellerJourney stage={journeyStage} tone="dark" />
          {journeyStage === "approved" && (
            <Link href="/seller/products" className="mt-4 inline-block border border-[#D4AF72]/60 px-4 py-2 text-[10px] uppercase tracking-[0.18em] text-[#E7C990] transition hover:bg-[#D4AF72]/10">Add a product →</Link>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Date range" className="flex flex-wrap gap-2">
            {RANGE_OPTIONS.map((option) => (
              <Link key={option} href={`/seller?range=${option}`} aria-current={option === range ? "page" : undefined} className={`border px-4 py-2 text-[11px] uppercase tracking-[0.16em] transition ${option === range ? "border-[#E7C990] bg-[#B99A68]/15 text-[#E7C990]" : "border-white/15 text-[#A7A198] hover:border-[#B99A68]/50 hover:text-[#F5F0E7]"}`}>
                {option === 365 ? "1 year" : `${option} days`}
              </Link>
            ))}
          </nav>
          <a href={`/api/seller/dashboard/export?range=${range}`} className="border border-[#B99A68]/50 px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-[#E8D8BD] transition hover:bg-[#B99A68]/10">Export CSV</a>
        </div>

        <section className={panel} aria-labelledby="seller-performance-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Seller performance · last {RATING_WINDOW_DAYS} days</p>
              <h2 id="seller-performance-title" className="mt-1 font-display text-2xl">{rating.trusted ? "Trusted Seller" : "Working towards Trusted Seller"}</h2>
            </div>
            <span className={`border px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] ${rating.trusted ? "border-[#E7C990] text-[#E7C990]" : "border-[#B99A68]/30 text-[#A7A198]"}`}>
              {rating.trusted ? "Badge shown to buyers" : "Badge not shown yet"}
            </span>
          </div>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["On-time dispatch", rating.onTimeRate === null ? "No orders yet" : `${Math.round(rating.onTimeRate * 100)}%`, "Ready to ship within 72 hours"],
              ["Return rate", rating.returnRate === null ? "No deliveries yet" : `${Math.round(rating.returnRate * 100)}%`, "Returned items ÷ delivered items"],
              ["Your cancellations", rating.cancelRate === null ? "—" : `${Math.round(rating.cancelRate * 100)}%`, "Orders you asked to cancel"],
              ["Buyer rating", rating.reviewAverage === null ? "No reviews yet" : `${rating.reviewAverage.toFixed(1)} ★`, `${rating.reviewCount} published reviews`],
            ].map(([title, value, hint]) => (
              <div key={title} className="border border-white/10 p-3">
                <dt className="text-[10px] uppercase tracking-[0.14em] text-[#A7A198]">{title}</dt>
                <dd className="mt-1 font-display text-2xl">{value}</dd>
                <dd className="mt-1 text-[11px] text-[#777168]">{hint}</dd>
              </div>
            ))}
          </dl>
          {!rating.trusted && rating.missing.length > 0 && (
            <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-[#D6CFC4]">
              {rating.missing.map((item) => <li key={item}>{item}</li>)}
            </ul>
          )}
        </section>

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi href="/seller/sales" label="Total sales" value={inr(k.totalSales)} footer={<Delta current={k.totalSales} previous={k.prevSales} />} />
          <Kpi href="/seller/sales" label="Today's sales" value={inr(k.todaySales)} footer="Today, IST" />
          <Kpi href="/seller/orders" label="Total orders" value={String(k.totalOrders)} footer={`In the last ${range} days`} />
          <Kpi href="/seller/orders" label="Pending orders" value={String(k.pending)} footer="Waiting to be accepted now" />
          <Kpi href="/seller/orders" label="Processing orders" value={String(k.processing)} footer="Accepted, packing or ready" />
          <Kpi href="/seller/dispatch" label="Shipped orders" value={String(k.shipped)} footer={`In transit · last ${range} days`} />
          <Kpi href="/seller/dispatch" label="Delivered orders" value={String(k.delivered)} footer={`Delivered · last ${range} days`} />
          <Kpi href="/seller/orders" label="Cancelled orders" value={String(k.cancelled)} footer={`Last ${range} days`} />
          <Kpi label="Return requests" value={String(k.returns)} footer={`Last ${range} days`} />
          <Kpi href="/seller/payouts" label="Total earnings" value={inr(k.totalEarnings)} footer={<Delta current={k.totalEarnings} previous={k.prevEarnings} />} />
          <Kpi href="/seller/payouts" label="Pending payout" value={inr(k.pendingPayout)} footer="Requested, not yet paid" />
          <Kpi href="/seller/payouts" label="Available balance" value={inr(k.availableBalance)} footer="Earned and not yet in a payout" />
          <Kpi href="/seller/inventory" label="Low stock products" value={String(k.lowStock)} footer="At or below the alert level" />
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <div className={panel}>
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Sales overview</p>
                <p className="mt-2 font-display text-2xl">{inr(k.totalSales)}</p>
              </div>
              <div className="text-xs"><Delta current={k.totalSales} previous={k.prevSales} /></div>
            </div>
            <div className="mt-4">
              <LineChart id="sales-overview" title="Daily sales, this period against the previous period" labels={trendLabels} format={inr} series={[
                { name: "This period", color: "#1E7B4F", values: data.trend.sales },
                { name: "Previous period", color: "#A3A3A3", values: data.trend.prevSales, dashed: true },
              ]} />
            </div>
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Revenue trend</p>
            <p className="mt-2 font-display text-2xl">{inr(k.totalSales)} <span className="text-xs text-[#777168]">running total</span></p>
            <div className="mt-4">
              <LineChart id="revenue-trend" title="Running revenue for the selected period" labels={trendLabels} format={inr} series={[
                { name: "Running revenue", color: "#1E7B4F", values: data.trend.cumulativeRevenue },
              ]} />
            </div>
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Orders trend</p>
            <p className="mt-2 font-display text-2xl">{k.totalOrders} orders</p>
            <div className="mt-4"><Bars rows={data.series.map((r) => ({ key: r.key, value: r.orders, title: r.key }))} format={(v) => `${v} orders`} /></div>
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Order status distribution</p>
            {statusTotal ? (
              <div className="mt-4">
                <Donut title="Order status distribution" center={String(statusTotal)} format={(v) => `${v} orders`} rows={data.orderStatus.map((row) => ({ name: STATUS_LABEL[row.status] ?? label(row.status), value: row.count }))} />
              </div>
            ) : <p className="mt-4 text-sm text-[#777168]">No orders in this period.</p>}
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Best-selling products</p>
            {data.bestSellers.length ? (
              <div className="mt-4 space-y-3">
                {data.bestSellers.map((row) => <HBar key={row.title} name={`${row.title} · ${row.units} units`} value={row.revenue} total={bestTotal} format={inr} />)}
              </div>
            ) : <p className="mt-4 text-sm text-[#777168]">No sales for your items in this period.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Category-wise sales</p>
            {data.categories.length ? (
              <div className="mt-4 space-y-3">
                {data.categories.map((row) => <HBar key={row.name} name={row.name} value={row.revenue} total={categoryTotal} format={inr} />)}
              </div>
            ) : <p className="mt-4 text-sm text-[#777168]">No category sales in this period.</p>}
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Returns and cancellations trend</p>
            <p className="mt-2 text-xs text-[#A7A198]">{k.cancelled} cancelled · {k.returns} return requests · return rate {Math.round(data.health.returnRate * 100)}% of units sold</p>
            <div className="mt-4">
              <LineChart id="returns-cancellations" title="Daily cancellations and return requests" labels={trendLabels} format={(v) => `${v}`} series={[
                { name: "Cancelled orders", color: "#C2362B", values: data.trend.cancelled },
                { name: "Return requests", color: "#B7791F", values: data.trend.returns, dashed: true },
              ]} />
            </div>
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Monthly earnings · last 12 months</p>
            {data.monthly.length ? (
              <div className="mt-4 space-y-3">
                {data.monthly.map((row) => <HBar key={row.key} name={row.key} value={row.amount} total={Math.max(1, ...data.monthly.map((m) => m.amount))} format={inr} />)}
              </div>
            ) : <p className="mt-4 text-sm text-[#777168]">No earnings recorded yet.</p>}
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Recent orders</p>
            {recentOrdersRows.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-xs">
                  <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]"><tr><th className="pb-2 pr-4">Order</th><th className="pb-2 pr-4">Status</th><th className="pb-2 pr-4">Date</th><th className="pb-2 text-right">Open</th></tr></thead>
                  <tbody>
                    {recentOrdersRows.map((row) => (
                      <tr key={row.id} className="border-t border-white/10 transition hover:bg-white/[0.03]">
                        <td className="py-2 pr-4 text-[#E7DCCB]">{row.orderNumber}</td>
                        <td className="py-2 pr-4 text-[#A7A198]">{STATUS_LABEL[row.status] ?? label(row.status)}</td>
                        <td className="py-2 pr-4 text-[#A7A198]">{dayLabel(row.createdAt)}</td>
                        <td className="py-2 text-right"><Link href={`/seller/orders?order=${encodeURIComponent(row.orderNumber)}`} className="text-[#E8D8BD] underline-offset-4 hover:underline">View</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="mt-4 text-sm text-[#777168]">No orders in this period.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Low stock alerts</p>
            {data.lowStockList.length ? (
              <div className="mt-4 space-y-2">
                {data.lowStockList.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 border-b border-black/10 pb-2 text-sm"><span className="text-[#F5F0E7]">{row.title} <span className="text-[10px] text-[#777168]">{row.sku}</span></span><span className="tabular-nums text-warn">{row.stock} left · alert at {row.threshold}</span></div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#777168]">Nothing is low on stock.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Products pending approval</p>
            {data.pendingApproval.length ? (
              <div className="mt-4 space-y-2">
                {data.pendingApproval.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 border-b border-white/10 pb-2 text-sm"><span className="text-[#E7DCCB]">{row.title}</span><span className="text-xs text-[#A7A198]">Submitted {dayLabel(row.createdAt)}</span></div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#777168]">No products waiting for approval.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Recent payouts</p>
            {data.recentPayouts.length ? (
              <div className="mt-4 space-y-2">
                {data.recentPayouts.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 border-b border-white/10 pb-2 text-sm"><span className="text-[#E7DCCB]">{inr(row.amount)}</span><span className="text-xs text-[#A7A198]">{label(row.status)}{row.paidAt ? ` · paid ${dayLabel(row.paidAt)}` : ""}{row.reference ? ` · ${row.reference}` : ""}</span></div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#777168]">No payouts yet.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Recent customer reviews</p>
            {data.recentReviews.length ? (
              <div className="mt-4 space-y-2">
                {data.recentReviews.map((row) => <div key={row.id} className="border-b border-white/10 pb-2 text-sm"><p className="text-[#E7DCCB]">{"★".repeat(row.rating)}<span className="text-[#444]">{"★".repeat(5 - row.rating)}</span> <span className="text-xs text-[#A7A198]">{row.product}</span></p>{row.title ? <p className="text-xs text-[#A7A198]">{row.title}</p> : null}<p className="text-[10px] text-[#777168]">{label(row.status)} · {dayLabel(row.createdAt)}</p></div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#777168]">No reviews yet.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Important notifications</p>
            {data.notifications.length ? (
              <div className="mt-4 space-y-2">
                {data.notifications.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 border-b border-white/10 pb-2 text-sm"><span className="text-[#E7DCCB]">{row.title}</span><span className="text-xs text-[#A7A198]">{dayLabel(row.createdAt)}</span></div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#777168]">No notifications yet.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Account health</p>
            <div className="mt-4 flex items-end gap-4">
              <p className={`font-display text-5xl ${data.health.score >= 80 ? "text-ok" : data.health.score >= 60 ? "text-warn" : "text-alert"}`}>{data.health.score}</p>
              <p className="pb-2 text-xs text-[#777168]">out of 100</p>
            </div>
            <div className="mt-4 space-y-2 text-xs text-[#A7A198]">
              {data.health.penalties.map((p) => <div key={p.label} className="flex justify-between"><span>{p.label}: {p.value}{p.label.includes("rate") ? "%" : ""}</span><span className="tabular-nums">−{p.points}</span></div>)}
              <p className="pt-2 text-[10px] text-[#777168]">Starts at 100. Cancellations and returns cost 2 points per 1%, capped at 40 points each. Each low-stock product costs 2 points, up to 5 products.</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
