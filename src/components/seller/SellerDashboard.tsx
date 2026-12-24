import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/customer-auth";
import { db } from "@/lib/db";
import { getSellerPortalSettings } from "@/lib/seller-portal-settings";
import { loadSellerDashboard, RANGE_OPTIONS } from "@/lib/seller-dashboard";
import { loadSellerRating, RATING_WINDOW_DAYS } from "@/lib/seller-rating";
import { Donut, LineChart } from "@/components/seller/SellerCharts";

const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
const dayLabel = (date: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" }).format(date);
const label = (value: string) => value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
const panel = "border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5 transition duration-300 hover:border-[#0A0A0A]/40";
const card = "border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5 transition duration-300 hover:-translate-y-1 hover:border-[#0A0A0A]/70 hover:bg-[#F5F5F5] hover:shadow-[0_18px_40px_-20px_rgba(231,201,144,0.55)]";

function Delta({ current, previous }: { current: number; previous: number }) {
  if (previous <= 0) return <span className="text-[#8A8A8A]">No earlier data to compare</span>;
  const change = ((current - previous) / previous) * 100;
  const up = change >= 0;
  return <span className={up ? "text-emerald-800" : "text-rose-800"}>{up ? "▲" : "▼"} {Math.abs(change).toFixed(0)}% vs previous period</span>;
}

function Kpi({ label: title, value, footer, href }: { label: string; value: string; footer: React.ReactNode; href?: string }) {
  const body = (
    <>
      <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">{title}</p>
      <p className="mt-2 font-display text-2xl text-[#0A0A0A]">{value}</p>
      <p className="mt-2 text-[11px] text-[#8A8A8A]">{footer}</p>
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
          <div className="w-full bg-gradient-to-t from-[#0A0A0A] to-[#0A0A0A] transition duration-300 hover:brightness-125" style={{ height: `${Math.max(row.value ? 3 : 0, (row.value / max) * 100)}%` }} />
        </div>
      ))}
    </div>
  );
}

function HBar({ name, value, total, format }: { name: string; value: number; total: number; format: (value: number) => string }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs"><span className="text-[#0A0A0A]">{name}</span><span className="tabular-nums text-[#5C5C5C]">{format(value)} · {pct}%</span></div>
      <div className="h-2 bg-black/5"><div className="h-2 bg-gradient-to-r from-[#0A0A0A] to-[#0A0A0A]" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

const STATUS_LABEL: Record<string, string> = { NEW: "Pending", ACCEPTED: "Processing", PACKED: "Processing", READY_TO_SHIP: "Ready to ship", CANCELLED: "Cancelled" };

export default async function SellerDashboard({ days }: { days: number }) {
  const customer = await getCustomerSession();
  if (!customer) redirect("/account/login?next=%2Fseller");
  const seller = await db.seller.findUnique({ where: { userId: customer.id }, select: { id: true, status: true } });
  if (!seller || seller.status !== "ACTIVE") {
    return <main className="mx-auto max-w-2xl px-5 py-20 text-[#0A0A0A]"><h1 className="font-display text-3xl">This account is not linked to a seller profile</h1></main>;
  }
  const portal = await getSellerPortalSettings();
  if (!portal.portalEnabled) {
    return <main className="mx-auto max-w-2xl px-5 py-20 text-[#0A0A0A]"><h1 className="font-display text-3xl">The seller portal is closed right now</h1></main>;
  }

  const range = (RANGE_OPTIONS as readonly number[]).includes(days) ? days : 30;
  const [data, rating] = await Promise.all([loadSellerDashboard(seller.id, range), loadSellerRating(seller.id)]);
  const k = data.kpis;
  const recentOrdersRows = data.recentSubOrders;
  const statusTotal = data.orderStatus.reduce((s, r) => s + r.count, 0);
  const shortDay = (key: string) => dayLabel(new Date(`${key}T00:00:00+05:30`));
  const trendLabels = data.trend.labels.map(shortDay);
  const categoryTotal = data.categories.reduce((s, c) => s + c.revenue, 0);
  const bestTotal = data.bestSellers.reduce((s, b) => s + b.revenue, 0);

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Seller portal</p>
            <h1 className="mt-2 font-display text-4xl text-[#0A0A0A]">Dashboard</h1>
            <p className="mt-2 max-w-3xl text-sm text-[#5C5C5C]">Your sales, orders and earnings for the selected period. Commission rates and bank details are not shown.</p>
          </div>
          <span className="mt-8 inline-flex shrink-0 items-center gap-2 self-start border border-emerald-400/50 bg-emerald-400/10 px-4 py-2 text-[10px] uppercase tracking-[0.22em] text-emerald-800">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            Approved seller
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <nav aria-label="Date range" className="flex flex-wrap gap-2">
            {RANGE_OPTIONS.map((option) => (
              <Link key={option} href={`/seller?range=${option}`} aria-current={option === range ? "page" : undefined} className={`border px-4 py-2 text-[11px] uppercase tracking-[0.16em] transition ${option === range ? "border-[#0A0A0A] bg-[#0A0A0A]/15 text-[#0A0A0A]" : "border-black/15 text-[#5C5C5C] hover:border-[#0A0A0A]/50 hover:text-[#0A0A0A]"}`}>
                {option === 365 ? "1 year" : `${option} days`}
              </Link>
            ))}
          </nav>
          <a href={`/api/seller/dashboard/export?range=${range}`} className="border border-[#0A0A0A]/50 px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10">Export CSV</a>
        </div>

        <section className={panel} aria-labelledby="seller-performance-title">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Seller performance · last {RATING_WINDOW_DAYS} days</p>
              <h2 id="seller-performance-title" className="mt-1 font-display text-2xl">{rating.trusted ? "Trusted Seller" : "Working towards Trusted Seller"}</h2>
            </div>
            <span className={`border px-3 py-1.5 text-[10px] uppercase tracking-[0.18em] ${rating.trusted ? "border-[#0A0A0A] text-[#0A0A0A]" : "border-[#0A0A0A]/30 text-[#5C5C5C]"}`}>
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
              <div key={title} className="border border-black/10 p-3">
                <dt className="text-[10px] uppercase tracking-[0.14em] text-[#5C5C5C]">{title}</dt>
                <dd className="mt-1 font-display text-2xl">{value}</dd>
                <dd className="mt-1 text-[11px] text-[#8A8A8A]">{hint}</dd>
              </div>
            ))}
          </dl>
          {!rating.trusted && rating.missing.length > 0 && (
            <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-[#333333]">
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
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Sales overview</p>
                <p className="mt-2 font-display text-2xl">{inr(k.totalSales)}</p>
              </div>
              <div className="text-xs"><Delta current={k.totalSales} previous={k.prevSales} /></div>
            </div>
            <div className="mt-4">
              <LineChart id="sales-overview" title="Daily sales, this period against the previous period" labels={trendLabels} format={inr} series={[
                { name: "This period", color: "#D4AF72", values: data.trend.sales },
                { name: "Previous period", color: "#8C7B63", values: data.trend.prevSales, dashed: true },
              ]} />
            </div>
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Revenue trend</p>
            <p className="mt-2 font-display text-2xl">{inr(k.totalSales)} <span className="text-xs text-[#8A8A8A]">running total</span></p>
            <div className="mt-4">
              <LineChart id="revenue-trend" title="Running revenue for the selected period" labels={trendLabels} format={inr} series={[
                { name: "Running revenue", color: "#E7C990", values: data.trend.cumulativeRevenue },
              ]} />
            </div>
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Orders trend</p>
            <p className="mt-2 font-display text-2xl">{k.totalOrders} orders</p>
            <div className="mt-4"><Bars rows={data.series.map((r) => ({ key: r.key, value: r.orders, title: r.key }))} format={(v) => `${v} orders`} /></div>
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Order status distribution</p>
            {statusTotal ? (
              <div className="mt-4">
                <Donut title="Order status distribution" center={String(statusTotal)} format={(v) => `${v} orders`} rows={data.orderStatus.map((row) => ({ name: STATUS_LABEL[row.status] ?? label(row.status), value: row.count }))} />
              </div>
            ) : <p className="mt-4 text-sm text-[#8A8A8A]">No orders in this period.</p>}
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Best-selling products</p>
            {data.bestSellers.length ? (
              <div className="mt-4 space-y-3">
                {data.bestSellers.map((row) => <HBar key={row.title} name={`${row.title} · ${row.units} units`} value={row.revenue} total={bestTotal} format={inr} />)}
              </div>
            ) : <p className="mt-4 text-sm text-[#8A8A8A]">No sales for your items in this period.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Category-wise sales</p>
            {data.categories.length ? (
              <div className="mt-4 space-y-3">
                {data.categories.map((row) => <HBar key={row.name} name={row.name} value={row.revenue} total={categoryTotal} format={inr} />)}
              </div>
            ) : <p className="mt-4 text-sm text-[#8A8A8A]">No category sales in this period.</p>}
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Returns and cancellations trend</p>
            <p className="mt-2 text-xs text-[#5C5C5C]">{k.cancelled} cancelled · {k.returns} return requests · return rate {Math.round(data.health.returnRate * 100)}% of units sold</p>
            <div className="mt-4">
              <LineChart id="returns-cancellations" title="Daily cancellations and return requests" labels={trendLabels} format={(v) => `${v}`} series={[
                { name: "Cancelled orders", color: "#E3A08A", values: data.trend.cancelled },
                { name: "Return requests", color: "#D4AF72", values: data.trend.returns, dashed: true },
              ]} />
            </div>
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Monthly earnings · last 12 months</p>
            {data.monthly.length ? (
              <div className="mt-4 space-y-3">
                {data.monthly.map((row) => <HBar key={row.key} name={row.key} value={row.amount} total={Math.max(1, ...data.monthly.map((m) => m.amount))} format={inr} />)}
              </div>
            ) : <p className="mt-4 text-sm text-[#8A8A8A]">No earnings recorded yet.</p>}
          </div>
        </section>

        <section className="grid gap-6 xl:grid-cols-2">
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Recent orders</p>
            {recentOrdersRows.length ? (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-xs">
                  <thead className="text-[9px] uppercase tracking-wider text-[#0A0A0A]"><tr><th className="pb-2 pr-4">Order</th><th className="pb-2 pr-4">Status</th><th className="pb-2 pr-4">Date</th><th className="pb-2 text-right">Open</th></tr></thead>
                  <tbody>
                    {recentOrdersRows.map((row) => (
                      <tr key={row.id} className="border-t border-black/10 transition hover:bg-black/[0.03]">
                        <td className="py-2 pr-4 text-[#0A0A0A]">{row.orderNumber}</td>
                        <td className="py-2 pr-4 text-[#5C5C5C]">{STATUS_LABEL[row.status] ?? label(row.status)}</td>
                        <td className="py-2 pr-4 text-[#5C5C5C]">{dayLabel(row.createdAt)}</td>
                        <td className="py-2 text-right"><Link href={`/seller/orders?order=${encodeURIComponent(row.orderNumber)}`} className="text-[#0A0A0A] underline-offset-4 hover:underline">View</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="mt-4 text-sm text-[#8A8A8A]">No orders in this period.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Low stock alerts</p>
            {data.lowStockList.length ? (
              <div className="mt-4 space-y-2">
                {data.lowStockList.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 border-b border-black/10 pb-2 text-sm"><span className="text-[#0A0A0A]">{row.title} <span className="text-[10px] text-[#8A8A8A]">{row.sku}</span></span><span className="tabular-nums text-amber-800">{row.stock} left · alert at {row.threshold}</span></div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#8A8A8A]">Nothing is low on stock.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Products pending approval</p>
            {data.pendingApproval.length ? (
              <div className="mt-4 space-y-2">
                {data.pendingApproval.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 border-b border-black/10 pb-2 text-sm"><span className="text-[#0A0A0A]">{row.title}</span><span className="text-xs text-[#5C5C5C]">Submitted {dayLabel(row.createdAt)}</span></div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#8A8A8A]">No products waiting for approval.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Recent payouts</p>
            {data.recentPayouts.length ? (
              <div className="mt-4 space-y-2">
                {data.recentPayouts.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 border-b border-black/10 pb-2 text-sm"><span className="text-[#0A0A0A]">{inr(row.amount)}</span><span className="text-xs text-[#5C5C5C]">{label(row.status)}{row.paidAt ? ` · paid ${dayLabel(row.paidAt)}` : ""}{row.reference ? ` · ${row.reference}` : ""}</span></div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#8A8A8A]">No payouts yet.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Recent customer reviews</p>
            {data.recentReviews.length ? (
              <div className="mt-4 space-y-2">
                {data.recentReviews.map((row) => <div key={row.id} className="border-b border-black/10 pb-2 text-sm"><p className="text-[#0A0A0A]">{"★".repeat(row.rating)}<span className="text-[#8A8A8A]">{"★".repeat(5 - row.rating)}</span> <span className="text-xs text-[#5C5C5C]">{row.product}</span></p>{row.title ? <p className="text-xs text-[#5C5C5C]">{row.title}</p> : null}<p className="text-[10px] text-[#8A8A8A]">{label(row.status)} · {dayLabel(row.createdAt)}</p></div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#8A8A8A]">No reviews yet.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Important notifications</p>
            {data.notifications.length ? (
              <div className="mt-4 space-y-2">
                {data.notifications.map((row) => <div key={row.id} className="flex items-center justify-between gap-3 border-b border-black/10 pb-2 text-sm"><span className="text-[#0A0A0A]">{row.title}</span><span className="text-xs text-[#5C5C5C]">{dayLabel(row.createdAt)}</span></div>)}
              </div>
            ) : <p className="mt-4 text-sm text-[#8A8A8A]">No notifications yet.</p>}
          </div>
          <div className={panel}>
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Account health</p>
            <div className="mt-4 flex items-end gap-4">
              <p className={`font-display text-5xl ${data.health.score >= 80 ? "text-emerald-800" : data.health.score >= 60 ? "text-amber-800" : "text-rose-800"}`}>{data.health.score}</p>
              <p className="pb-2 text-xs text-[#8A8A8A]">out of 100</p>
            </div>
            <div className="mt-4 space-y-2 text-xs text-[#5C5C5C]">
              {data.health.penalties.map((p) => <div key={p.label} className="flex justify-between"><span>{p.label}: {p.value}{p.label.includes("rate") ? "%" : ""}</span><span className="tabular-nums">−{p.points}</span></div>)}
              <p className="pt-2 text-[10px] text-[#8A8A8A]">Starts at 100. Cancellations and returns cost 2 points per 1%, capped at 40 points each. Each low-stock product costs 2 points, up to 5 products.</p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
