import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import ProductManager from "@/components/admin/ProductManager";
import { getSellerPortalSettings } from "@/lib/seller-portal-settings";


const pageDescriptions: Record<string, string> = {
  overview: "Your sales, stock and orders at a glance. Commission and bank details are not shown.",
  sales: "Daily sales for your items, by IST day.",
  dispatch: "Orders waiting to be packed and dispatched, oldest first.",
  products: "Add a product and track its approval. New listings go live after JEEVA approves.",
  payouts: "Status of your settlements. Commission and bank details are not shown.",
};

const pageTitles: Record<string, string> = {
  overview: "Dashboard",
  sales: "Daily sales",
  dispatch: "Dispatch queue",
  orders: "Orders",
  inventory: "Inventory",
  stock: "Inventory",
  products: "Products",
  payouts: "Payouts",
};

const DAY = 86400000;
const IST = "Asia/Kolkata";
const CANCELLED = { notIn: ["CANCELLED"] as never[] };

const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
const num = (value: { toString(): string } | null | undefined) => Number(value?.toString() ?? 0);
const dayKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: IST, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const dayLabel = (date: Date) => new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "2-digit", month: "short" }).format(date);
const label = (value: string) => value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());

function Metric({ label, value, sub, delta = null, warn = false, href }: { label: string; value: string; sub: string; delta?: number | null; warn?: boolean; href: string }) {
  return (
    <Link href={href} title={`Open ${label.toLowerCase()}`} className="group block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B99A68]"><div className="relative overflow-hidden border border-[#B99A68]/20 bg-[#111110] p-5 transition duration-300 hover:-translate-y-1 hover:border-[#D9BD8D]/70 hover:bg-[#171512] hover:shadow-[0_18px_40px_-20px_rgba(231,201,144,0.55)]">
      <p className="text-[10px] uppercase tracking-[0.18em] text-[#A7A198]">{label}</p>
      <p className={`mt-3 break-words font-display text-3xl ${warn ? "text-amber-300" : "text-[#F5F0E7]"}`}>{value}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-[#777168]">
        {delta !== null ? <span className={delta >= 0 ? "text-emerald-300" : "text-rose-300"}>{delta >= 0 ? "▲" : "▼"} {Math.abs(delta).toFixed(0)}%</span> : null}
        <span>{sub}</span>
      </div>
    </div></Link>
  );
}

const TONE: Record<"gold" | "alert" | "muted", string> = { gold: "bg-[#B99A68]", alert: "bg-amber-300", muted: "bg-[#777168]" };

function Signal({ href, label, value, tone }: { href: string; label: string; value: string; tone: "gold" | "alert" | "muted" }) {
  return (
    <li>
      <Link href={href} className="group flex items-center justify-between gap-3 py-3.5 transition hover:bg-white/[0.02]">
        <span className="flex items-center gap-3 text-sm text-[#D6CFC4]"><span className={`h-1.5 w-1.5 rounded-full ${TONE[tone]}`} />{label}</span>
        <span className="font-display text-xl text-[#F5F0E7] group-hover:text-[#E8D8BD]">{value}</span>
      </Link>
    </li>
  );
}

function StatRow({ items }: { items: { label: string; value: string }[] }) {
  return (
    <section className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="border border-[#B99A68]/20 bg-[#111110] p-5 transition duration-300 hover:-translate-y-1 hover:border-[#D9BD8D]/70 hover:bg-[#171512] hover:shadow-[0_18px_40px_-20px_rgba(231,201,144,0.55)]">
          <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">{item.label}</p>
          <p className="mt-2 font-display text-2xl text-[#F5F0E7]">{item.value}</p>
        </div>
      ))}
    </section>
  );
}

function Panel({ id, title, eyebrow, children, hidden = false }: { id?: string; title: string; eyebrow: string; children: React.ReactNode; hidden?: boolean }) {
  return (
    <section id={id} hidden={hidden} aria-label={title} data-eyebrow={eyebrow} className="scroll-mt-6 border border-[#B99A68]/20 bg-[#111110] p-5 transition duration-300 hover:border-[#B99A68]/40">
      {children}
    </section>
  );
}

export default async function SellerPortalView({ only }: { only?: string }) {
  const customer = await getCustomerSession();
  if (!customer) redirect("/account/login?next=%2Fseller");

  // Only the seller linked to this customer account is shown. Nothing from other sellers is queried.
  const seller = await db.seller.findUnique({ where: { userId: customer.id }, select: { id: true, name: true, businessName: true, status: true } });
  if (!seller || seller.status !== "ACTIVE") {
    return (
      <main className="mx-auto max-w-2xl px-5 py-20 text-[#F5F0E7]">
        <p className="text-[10px] uppercase tracking-[0.22em] text-[#B99A68]">Seller dashboard</p>
        <h1 className="mt-3 font-display text-3xl">This account is not linked to a seller profile</h1>
        <p className="mt-4 text-sm text-[#A7A198]">If you are an approved JEEVA seller, ask the JEEVA team to link this account. Otherwise you can apply from the Sell page.</p>
      </main>
    );
  }

  const portal = await getSellerPortalSettings();
  if (!portal.portalEnabled) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-20 text-[#F5F0E7]">
        <p className="text-[10px] uppercase tracking-[0.22em] text-[#B99A68]">Seller dashboard</p>
        <h1 className="mt-3 font-display text-3xl">The seller portal is closed right now</h1>
        <p className="mt-4 text-sm text-[#A7A198]">JEEVA has paused the seller portal. Please check back later.</p>
      </main>
    );
  }

  const [categories, myProducts, fulfilmentRows] = await Promise.all([
    db.category.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" }, take: 200 }),
    db.product.findMany({ where: { sellerId: seller.id, deletedAt: null }, select: { id: true, title: true, status: true, price: true, reviewNote: true, createdAt: true, variants: { select: { stock: true } } }, orderBy: { createdAt: "desc" }, take: 50 }),
    db.sellerSubOrder.groupBy({ by: ["status"], where: { sellerId: seller.id }, _count: { _all: true } }),
  ]);
  const fulfilment = new Map<string, number>(fulfilmentRows.map((row) => [row.status, row._count._all]));
  const newOrders = fulfilment.get("NEW") ?? 0;
  const inPacking = (fulfilment.get("ACCEPTED") ?? 0) + (fulfilment.get("PACKED") ?? 0);
  const statusText: Record<string, string> = { PENDING_APPROVAL: "Waiting for approval", ACTIVE: "Live", DRAFT: "Needs changes", ARCHIVED: "Archived" };

  const now = Date.now();
  const start14 = new Date(now - 14 * DAY);
  const start30 = new Date(now - 30 * DAY);
  const twoDaysAgo = new Date(now - 2 * DAY);

  const [items30, recentItems, pendingShipments, overdueCount, shippedRecent, returns14, variants, payouts] = await Promise.all([
    db.orderItem.findMany({ where: { sellerId: seller.id, order: { placedAt: { gte: start30 }, status: CANCELLED } }, select: { titleSnapshot: true, lineTotal: true, quantity: true, order: { select: { placedAt: true } } }, take: 5000 }),
    db.orderItem.findMany({ where: { sellerId: seller.id, order: { status: CANCELLED } }, select: { id: true, titleSnapshot: true, quantity: true, lineTotal: true, order: { select: { orderNumber: true, placedAt: true, status: true } } }, orderBy: { order: { placedAt: "desc" } }, take: 15 }),
    db.shipment.findMany({ where: { sellerId: seller.id, shippedAt: null, cancelledAt: null }, select: { id: true, status: true, createdAt: true, order: { select: { orderNumber: true } } }, orderBy: { createdAt: "asc" }, take: 50 }),
    db.shipment.count({ where: { sellerId: seller.id, shippedAt: null, cancelledAt: null, createdAt: { lt: twoDaysAgo } } }),
    db.shipment.findMany({ where: { sellerId: seller.id, shippedAt: { gte: start30 }, cancelledAt: null }, select: { shippedAt: true, order: { select: { placedAt: true } } }, take: 1000 }),
    db.returnRequest.count({ where: { orderItem: { sellerId: seller.id }, createdAt: { gte: start14 } } }),
    db.productVariant.findMany({ where: { isActive: true, product: { sellerId: seller.id, deletedAt: null } }, select: { sku: true, size: true, colorName: true, stock: true, lowStockThreshold: true, product: { select: { title: true } } }, orderBy: { stock: "asc" }, take: 300 }),
    db.sellerPayout.findMany({ where: { sellerId: seller.id }, select: { amount: true, status: true, periodStart: true, periodEnd: true, reference: true, paidAt: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);

  // Sales and daily series (IST days, last 14 days)
  const dailyKeys = Array.from({ length: 14 }, (_, i) => new Date(now - (13 - i) * DAY));
  const daily = new Map(dailyKeys.map((date) => [dayKey(date), { label: dayLabel(date), value: 0 }]));
  let sales14 = 0;
  let sales30 = 0;
  let units30 = 0;
  for (const item of items30) {
    const amount = num(item.lineTotal);
    sales30 += amount;
    units30 += item.quantity;
    if (item.order.placedAt >= start14) {
      sales14 += amount;
      const bucket = daily.get(dayKey(item.order.placedAt));
      if (bucket) bucket.value += amount;
    }
  }
  let prev14 = 0;
  const productTotals = new Map<string, { revenue: number; units: number }>();
  for (const item of items30) {
    const amount = num(item.lineTotal);
    if (item.order.placedAt < start14) prev14 += amount;
    const row = productTotals.get(item.titleSnapshot) ?? { revenue: 0, units: 0 };
    row.revenue += amount;
    row.units += item.quantity;
    productTotals.set(item.titleSnapshot, row);
  }
  const topProducts = [...productTotals.entries()].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 5);
  const topMax = Math.max(1, ...topProducts.map(([, row]) => row.revenue));
  const pctChange = prev14 > 0 ? ((sales14 - prev14) / prev14) * 100 : null;
  const todayLabel = new Intl.DateTimeFormat("en-IN", { timeZone: IST, weekday: "long", day: "2-digit", month: "long", year: "numeric" }).format(new Date(now));
  // Greeting by the IST hour, so it matches the seller's local time.
  const istHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: IST, hour: "2-digit", hourCycle: "h23" }).format(new Date(now)));
  const greeting = istHour >= 5 && istHour < 12 ? "Good morning" : istHour >= 12 && istHour < 17 ? "Good afternoon" : istHour >= 17 && istHour < 21 ? "Good evening" : "Good night";
  const series = [...daily.values()];
  const seriesMax = Math.max(1, ...series.map((row) => row.value));
  const dispatchHours = shippedRecent.flatMap((shipment) => (shipment.shippedAt && shipment.order ? [(shipment.shippedAt.getTime() - shipment.order.placedAt.getTime()) / 3600000] : []));
  const avgDispatch = dispatchHours.length ? dispatchHours.reduce((sum, hours) => sum + hours, 0) / dispatchHours.length : null;
  const lowStock = variants.filter((variant) => variant.stock <= variant.lowStockThreshold);
  const paidTotal = payouts.filter((payout) => payout.status === "PAID").reduce((sum, payout) => sum + num(payout.amount), 0);
  const inProcess = payouts.filter((payout) => ["DRAFT", "APPROVED", "PROCESSING"].includes(payout.status)).reduce((sum, payout) => sum + num(payout.amount), 0);

  return (
    <main className="min-h-screen bg-[#090909] text-[#F5F0E7]"><div className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Seller portal</p>
          <h1 className="mt-2 font-display text-4xl text-[#F5F0E7]">{pageTitles[only ?? "overview"] ?? "Dashboard"}</h1>
          <p className="mt-2 max-w-3xl text-sm text-[#A7A198]">{pageDescriptions[only ?? "overview"] ?? pageDescriptions.overview}</p>
        </div>
        <span className="mt-8 inline-flex shrink-0 items-center gap-2 self-start border border-emerald-400/50 bg-emerald-400/10 px-4 py-2 text-[10px] uppercase tracking-[0.22em] text-emerald-300">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            Approved seller
          </span>

      </div>

      <div id="overview" hidden={!!only && only !== "overview"} className="scroll-mt-6 space-y-8">
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric href="/seller/sales" label="Sales · last 14 days" value={inr(sales14)} delta={pctChange} sub={`${inr(sales30)} in 30 days`} />
          <Metric href="/seller/sales" label="Units sold · 30 days" value={String(units30)} sub={`Avg ${inr(units30 ? sales30 / units30 : 0)} per unit`} />
          <Metric href="/seller/orders" label="New orders to accept" value={String(newOrders)} sub={`${inPacking} accepted or packing`} warn={newOrders > 0} />
          <Metric href="/seller/dispatch" label="Overdue dispatch" value={String(overdueCount)} sub={`${pendingShipments.length} awaiting dispatch · ${avgDispatch === null ? "no dispatch data" : `avg ${avgDispatch.toFixed(1)} hrs`}`} warn={overdueCount > 0} />
        </section>

        <section className="grid gap-6 xl:grid-cols-3">
          <div className="border border-[#B99A68]/20 bg-[#111110] p-5 sm:p-6 xl:col-span-2">
            <p className="mb-1 text-[9px] uppercase tracking-[0.2em] text-[#B99A68]">Your items · last 30 days</p>
            <h2 className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Top products</h2>
            {topProducts.length ? (
              <ul className="mt-5 space-y-4">
                {topProducts.map(([title, row]) => (
                  <li key={title}>
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                      <span className="text-[#E7DCCB]">{title}</span>
                      <span className="tabular-nums text-[#D9BD8D]">{inr(row.revenue)} <span className="text-[11px] text-[#777168]">· {row.units} units</span></span>
                    </div>
                    <div className="mt-2 h-1.5 w-full bg-white/5">
                      <div className="h-full bg-gradient-to-r from-[#8C7B63] to-[#D4AF72]" style={{ width: `${(row.revenue / topMax) * 100}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-5 text-sm text-[#777168]">No sales for your items in the last 30 days.</p>}
          </div>

          <div className="border border-[#B99A68]/20 bg-[#111110] p-5 sm:p-6">
            <p className="mb-1 text-[9px] uppercase tracking-[0.2em] text-[#B99A68]">Needs attention</p>
            <h2 className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Action queue</h2>
            <ul className="mt-3 divide-y divide-white/5">
              <Signal href="/seller/inventory" label="Low stock variants" value={String(lowStock.length)} tone={lowStock.length > 0 ? "alert" : "muted"} />
              <Signal href="/seller/orders" label="Return requests · 14 days" value={String(returns14)} tone={returns14 > 0 ? "gold" : "muted"} />
            </ul>
          </div>
        </section>
      </div>

      <Panel id="sales" hidden={only !== "sales"} title="Daily sales" eyebrow="Last 14 days · IST days">
        <StatRow items={[
          { label: "Sales · 14 days", value: inr(sales14) },
          { label: "Sales · 30 days", value: inr(sales30) },
          { label: "Units · 30 days", value: String(units30) },
          { label: "Avg per unit", value: inr(units30 ? sales30 / units30 : 0) },
        ]} />
        <div className="flex h-40 items-end gap-1.5">
          {series.map((row) => (
            <div key={row.label + row.value} className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1" title={`${row.label}: ${inr(row.value)}`}>
              <div className="flex-1 bg-gradient-to-t from-[#8C7B63] to-[#D4AF72]" style={{ height: `${Math.max(row.value ? 3 : 0, (row.value / seriesMax) * 100)}%`, alignSelf: "flex-end" }} />
              <p className="truncate text-center text-[9px] text-[#777168]">{row.label.split(" ")[0]}</p>
            </div>
          ))}
        </div>
      </Panel>

      <section hidden={only !== "dispatch" && only !== "orders"} className="grid min-w-0 grid-cols-1 gap-6">
        <Panel id="dispatch" hidden={only !== "dispatch"} title="Dispatch queue" eyebrow="Oldest first">
          <StatRow items={[
            { label: "Awaiting dispatch", value: String(pendingShipments.length) },
            { label: "Overdue", value: String(overdueCount) },
            { label: "Avg dispatch", value: avgDispatch === null ? "—" : `${avgDispatch.toFixed(1)} hrs` },
            { label: "Accepted or packing", value: String(inPacking) },
          ]} />
          {pendingShipments.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-xs">
                  <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]">
                    <tr><th className="pb-3 pr-4">Order</th><th className="pb-3 pr-4">Status</th><th className="pb-3 pr-4">Waiting</th><th className="pb-3 pr-4">SLA</th><th className="pb-3 text-right">Next step</th></tr>
                  </thead>
                  <tbody>
                    {pendingShipments.slice(0, 15).map((shipment) => {
                      const ageHours = Math.max(0, Math.round((now - shipment.createdAt.getTime()) / 3600000));
                      const sla = ageHours >= 48 ? "Overdue" : ageHours >= 24 ? "Due soon" : "On time";
                      const tone = sla === "Overdue" ? "border-rose-400/40 text-rose-300" : sla === "Due soon" ? "border-amber-400/40 text-amber-300" : "border-emerald-400/40 text-emerald-300";
                      return (
                        <tr key={shipment.id} className="border-t border-white/10 align-middle transition hover:bg-white/[0.03]">
                          <td className="py-3 pr-4 text-[#E7DCCB]">{shipment.order?.orderNumber ?? "Order"}</td>
                          <td className="py-3 pr-4 text-[#A7A198]">{label(shipment.status)}</td>
                          <td className="py-3 pr-4 tabular-nums text-[#A7A198]">{dayLabel(shipment.createdAt)} · <span className="text-[#F5F0E7]">{ageHours} hrs</span></td>
                          <td className="py-3 pr-4"><span className={`inline-block border px-2 py-0.5 text-[10px] uppercase tracking-wider ${tone}`}>{sla}</span></td>
                          <td className="py-3 text-right"><Link href={`/seller/orders?order=${encodeURIComponent(shipment.order?.orderNumber ?? "")}`} className="border border-[#B99A68]/50 px-3 py-1.5 text-[10px] uppercase tracking-wider text-[#E8D8BD] transition hover:bg-[#B99A68]/10">Open order</Link></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {pendingShipments.length > 15 && <p className="mt-4 text-[10px] text-[#777168]">Showing the oldest 15 of {pendingShipments.length}.</p>}
            </>
          ) : (
            <div className="py-10 text-center">
              <p className="font-display text-2xl text-[#F5F0E7]">All clear</p>
              <p className="mt-2 text-sm text-[#777168]">Nothing is waiting for dispatch right now.</p>
            </div>
          )}
        </Panel>

        <Panel id="orders" hidden={only !== "orders"} title="Recent orders" eyebrow="Your items, latest first">
          {recentItems.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] text-left text-xs">
                <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]"><tr><th className="pb-2">Order</th><th className="pb-2">Item</th><th className="pb-2 text-right">Qty</th><th className="pb-2 text-right">Value</th><th className="pb-2">Status</th></tr></thead>
                <tbody>
                  {recentItems.map((item) => (
                    <tr key={item.id} className="border-t border-white/10">
                      <td className="py-2 text-[#E7DCCB]">{item.order.orderNumber}<p className="text-[10px] text-[#777168]">{dayLabel(item.order.placedAt)}</p></td>
                      <td className="py-2 text-[#C5BFB5]">{item.titleSnapshot}</td>
                      <td className="py-2 text-right tabular-nums">{item.quantity}</td>
                      <td className="py-2 text-right tabular-nums text-[#D9BD8D]">{inr(num(item.lineTotal))}</td>
                      <td className="py-2 text-[#A7A198]">{label(item.order.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-[#777168]">No orders for your items yet.</p>}
        </Panel>
      </section>

      <section hidden={only !== "stock" && only !== "payouts"} className="grid gap-6 xl:grid-cols-2">
        <Panel id="stock" hidden={only !== "stock"} title="Stock" eyebrow="Lowest first">
          {variants.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[440px] text-left text-xs">
                <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]"><tr><th className="pb-2">Product</th><th className="pb-2">Variant</th><th className="pb-2">SKU</th><th className="pb-2 text-right">Stock</th></tr></thead>
                <tbody>
                  {variants.slice(0, 25).map((variant) => {
                    const low = variant.stock <= variant.lowStockThreshold;
                    return (
                      <tr key={variant.sku} className="border-t border-white/10">
                        <td className="py-2 text-[#E7DCCB]">{variant.product.title}</td>
                        <td className="py-2 text-[#A7A198]">{[variant.size, variant.colorName].filter(Boolean).join(" · ") || "Standard"}</td>
                        <td className="py-2 text-[#777168]">{variant.sku}</td>
                        <td className={`py-2 text-right tabular-nums ${low ? "text-amber-300" : "text-[#D9BD8D]"}`}>{variant.stock}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-[#777168]">No active products linked to your account.</p>}
        </Panel>

        <Panel id="payouts" hidden={only !== "payouts"} title="Payouts" eyebrow="Status of your settlements">
          <StatRow items={[
            { label: "Settlements", value: String(payouts.length) },
            { label: "Total amount", value: inr(payouts.reduce((sum, p) => sum + num(p.amount), 0)) },
            { label: "Paid", value: String(payouts.filter((p) => p.paidAt).length) },
            { label: "Pending", value: String(payouts.filter((p) => !p.paidAt).length) },
          ]} />
          {payouts.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[440px] text-left text-xs">
                <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]"><tr><th className="pb-2">Date</th><th className="pb-2">Period</th><th className="pb-2">Reference</th><th className="pb-2">Status</th><th className="pb-2 text-right">Amount</th></tr></thead>
                <tbody>
                  {payouts.map((payout, index) => (
                    <tr key={`${payout.createdAt.getTime()}-${index}`} className="border-t border-white/10">
                      <td className="py-2 text-[#E7DCCB]">{dayLabel(payout.createdAt)}</td>
                      <td className="py-2 text-[#A7A198]">{payout.periodStart && payout.periodEnd ? `${dayLabel(payout.periodStart)} – ${dayLabel(payout.periodEnd)}` : "—"}</td>
                      <td className="py-2 text-[#777168]">{payout.reference || "—"}</td>
                      <td className="py-2 text-[#A7A198]">{label(payout.status)}{payout.paidAt ? ` · ${dayLabel(payout.paidAt)}` : ""}</td>
                      <td className="py-2 text-right tabular-nums text-[#D9BD8D]">{inr(num(payout.amount))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-[#777168]">No payouts yet.</p>}
          <p className="mt-4 text-[10px] text-[#777168]">Commission details and bank information are not shown here.</p>
        </Panel>
      </section>
      <section id="products" hidden={only !== "products"} className="scroll-mt-6 border border-[#B99A68]/20 bg-[#111110] p-5">
        {portal.submissionsEnabled ? <ProductManager sellerMode /> : <p className="text-sm text-[#A7A198]">New product submissions are paused by JEEVA. Your existing products are unchanged.</p>}
      </section>
    </div></main>
  );
}
