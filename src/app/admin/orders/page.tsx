import Link from "next/link";
import { istDayStart } from "@/lib/ist";
import { db } from "@/lib/db";
import { requirePagePermission } from "@/lib/admin-page-guard";

export const dynamic = "force-dynamic";

const statuses = ["ORDER_PLACED","PAYMENT_PENDING","PENDING_CONFIRMATION","ON_HOLD","EXCEPTION","CONFIRMED","PROCESSING","PARTIALLY_FULFILLED","PACKING","FULFILLED","SHIPPED","OUT_FOR_DELIVERY","DELIVERED","CANCELLED","RETURN_REQUESTED","RETURNED","REFUNDED"];
const pageSize = 25;

function label(value: string) {
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}
const STATUS_TONE: Record<string, string> = {
  DELIVERED: "border-emerald-600/40 text-emerald-300",
  CONFIRMED: "border-sky-500/40 text-sky-200",
  PROCESSING: "border-sky-500/40 text-sky-200",
  PACKING: "border-sky-500/40 text-sky-200",
  SHIPPED: "border-violet-500/40 text-violet-200",
  OUT_FOR_DELIVERY: "border-violet-500/40 text-violet-200",
  ON_HOLD: "border-amber-500/50 text-amber-200",
  EXCEPTION: "border-red-500/50 text-red-200",
  PAYMENT_PENDING: "border-amber-500/30 text-amber-100",
  PARTIALLY_FULFILLED: "border-sky-400/40 text-sky-100",
  FULFILLED: "border-sky-400/40 text-sky-100",
  PENDING_CONFIRMATION: "border-amber-500/40 text-amber-200",
  ORDER_PLACED: "border-amber-500/40 text-amber-200",
  RETURN_REQUESTED: "border-amber-500/40 text-amber-200",
  CANCELLED: "border-red-500/40 text-red-300",
  RETURNED: "border-stone-500/40 text-stone-300",
  REFUNDED: "border-stone-500/40 text-stone-300",
};
function money(value: { toString(): string } | number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value.toString()));
}
function validDate(value?: string) {
  // A filter date means that whole day in India (12:00 am IST), not UTC midnight.
  return istDayStart(value);
}

import AdminPageHeader from "@/components/admin/AdminPageHeader";

export const metadata = { title: "Orders" };

export default async function AdminOrdersPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; payment?: string; supplier?: string; from?: string; to?: string; page?: string; sort?: string; test?: string }>;
}) {
  const actor = await requirePagePermission("orders:read", "/admin/orders");
  const params = await searchParams;
  const query = (params.q ?? "").trim().slice(0, 100);
  const status = statuses.includes(params.status ?? "") ? params.status : undefined;
  const payment = (params.payment ?? "").trim().slice(0, 40);
  // Supplier filtering is owner-only (prevents staff inferring supplier mapping).
  const supplier = actor.isOwner ? (params.supplier ?? "").trim().slice(0, 80) : "";
  const from = validDate(params.from);
  const toDate = validDate(params.to);
  const to = toDate ? new Date(toDate.getTime() + 86400000) : undefined;
  const sort = ["oldest", "amount_high", "amount_low"].includes(params.sort ?? "") ? params.sort : "newest";
  const parsedPage = Number(params.page ?? "1");
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, 100000) : 1;
  // Test/demo orders are hidden unless the owner asks for them, so counts match the dashboard and finance.
  const showTest = params.test === "1";
  const where = {
    ...(showTest ? {} : { isDemo: false }),
    ...(status ? { status: status as never } : {}),
    ...(payment ? { paymentMethodLabel: { contains: payment, mode: "insensitive" as const } } : {}),
    ...(supplier ? { items: { some: { sellerId: supplier } } } : {}),
    ...(from || to ? { placedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
    ...(query ? { OR: [
      { orderNumber: { contains: query, mode: "insensitive" as const } },
      { email: { contains: query, mode: "insensitive" as const } },
      { phone: { contains: query, mode: "insensitive" as const } },
    ] } : {}),
  };
  const orderBy = sort === "oldest" ? { placedAt: "asc" as const } : sort === "amount_high" ? { grandTotal: "desc" as const } : sort === "amount_low" ? { grandTotal: "asc" as const } : { placedAt: "desc" as const };
  const [orders, total, statusCounts, deliveredTotals, suppliers] = await Promise.all([
    db.order.findMany({
      where, orderBy, skip: (page - 1) * pageSize, take: pageSize,
      select: { id: true, orderNumber: true, email: true, phone: true, status: true, grandTotal: true, placedAt: true, isDemo: true, paymentMethodLabel: true,
        items: { select: { sellerId: true, sellerNameSnapshot: true, sellerBusinessNameSnapshot: true } } },
    }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["status"], where: showTest ? {} : { isDemo: false }, _count: { _all: true } }),
    db.order.aggregate({ where: { status: "DELIVERED", isDemo: false }, _count: { _all: true }, _sum: { grandTotal: true } }),
    db.seller.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true, businessName: true } }),
  ]);
  const counts = new Map(statusCounts.map((item) => [item.status, item._count._all]));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const queryString = (nextPage: number) => {
    const next = new URLSearchParams();
    if (query) next.set("q", query);
    if (status) next.set("status", status);
    if (payment) next.set("payment", payment);
    if (supplier) next.set("supplier", supplier);
    if (params.from) next.set("from", params.from);
    if (params.to) next.set("to", params.to);
    if (sort) next.set("sort", sort);
    if (showTest) next.set("test", "1");
    if (nextPage > 1) next.set("page", String(nextPage));
    return "/admin/orders" + (next.size ? "?" + next.toString() : "");
  };

  return (
    <main className="mx-auto min-h-screen max-w-[1600px] bg-[#090909] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <AdminPageHeader
          eyebrow="Store operations"
          title="Order management"
          description="All orders · Live database records · INR"
        />

        <section aria-live="polite" className={`mt-8 flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${(counts.get("PENDING_CONFIRMATION") ?? 0) + (counts.get("RETURN_REQUESTED") ?? 0) ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
          <span>{(counts.get("PENDING_CONFIRMATION") ?? 0) + (counts.get("RETURN_REQUESTED") ?? 0) ? `${(counts.get("PENDING_CONFIRMATION") ?? 0) + (counts.get("RETURN_REQUESTED") ?? 0)} orders need confirmation or a return decision` : "No order needs confirmation or a return decision"}</span>
          <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · orders</span>
        </section>
        <section className="mt-4 border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111111] to-[#111111] px-5 py-4">
          <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Orders brief · live</p>
          <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
            {statusCounts.reduce((sum, item) => sum + item._count._all, 0)} orders in total · {counts.get("PENDING_CONFIRMATION") ?? 0} awaiting confirmation · {counts.get("RETURN_REQUESTED") ?? 0} return requests · {deliveredTotals._count._all} delivered.
          </p>
        </section>

        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["All orders", String(statusCounts.reduce((sum, item) => sum + item._count._all, 0))],
            ["Needs attention", String((counts.get("PENDING_CONFIRMATION") ?? 0) + (counts.get("RETURN_REQUESTED") ?? 0))],
            ["In fulfilment", String(["CONFIRMED","PROCESSING","PACKING","SHIPPED","OUT_FOR_DELIVERY"].reduce((sum, key) => sum + (counts.get(key as never) ?? 0), 0))],
            ["Delivered sales", actor.isOwner ? money(deliveredTotals._sum.grandTotal ?? 0) : "Owner only"],
          ].map(([title, value]) => <div key={title} className="border border-[#B99A68]/25 bg-[#111111] p-5"><p className="text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">{title}</p><p className="mt-3 text-2xl font-medium text-[#E8D8BD] tabular-nums">{value}</p></div>)}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {["PENDING_CONFIRMATION","PROCESSING","SHIPPED","RETURN_REQUESTED"].map((key) => <div key={key} className="border border-[#B99A68]/15 px-4 py-3"><p className="text-[10px] uppercase tracking-wider text-[#777168]">{label(key)}</p><p className="mt-1 text-lg text-[#D9BD8D]">{counts.get(key as never) ?? 0}</p></div>)}
        </div>

        <form className="mt-8 grid gap-3 border border-[#B99A68]/25 bg-[#111111] p-5 sm:grid-cols-2 lg:grid-cols-4">
          <input type="search" name="q" defaultValue={query} placeholder="Order number, email or phone" className="min-w-0 border border-[#B99A68]/25 bg-[#090909] px-4 py-3 text-sm text-white outline-none focus:border-[#B99A68]" />
          <select name="status" defaultValue={status ?? ""} className="border border-[#B99A68]/25 bg-[#090909] px-4 py-3 text-sm text-white"><option value="">All order statuses</option>{statuses.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select>
          <select name="payment" defaultValue={payment} className="border border-[#B99A68]/25 bg-[#090909] px-4 py-3 text-sm text-white"><option value="">All payment methods</option><option value="COD">Cash on delivery</option><option value="Razorpay">Razorpay / prepaid</option><option value="UPI">UPI</option><option value="Card">Card</option></select>
          <select name="supplier" defaultValue={supplier} className="border border-[#B99A68]/25 bg-[#090909] px-4 py-3 text-sm text-white"><option value="">All suppliers</option>{(actor.isOwner ? suppliers : []).map((item) => <option key={item.id} value={item.id}>{item.businessName || item.name}</option>)}</select>
          <label className="text-xs text-[#A7A198]">From date<input type="date" name="from" defaultValue={params.from ?? ""} className="mt-2 w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-3 text-sm text-white" /></label>
          <label className="text-xs text-[#A7A198]">To date<input type="date" name="to" defaultValue={params.to ?? ""} className="mt-2 w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-3 text-sm text-white" /></label>
          <select name="sort" defaultValue={sort} className="border border-[#B99A68]/25 bg-[#090909] px-4 py-3 text-sm text-white"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="amount_high">Highest amount</option><option value="amount_low">Lowest amount</option></select>
          <label className="flex items-center gap-2 text-xs text-[#A7A198]"><input type="checkbox" name="test" value="1" defaultChecked={showTest} className="accent-[#B99A68]" />Show test orders</label>
          <div className="flex gap-2"><button className="flex-1 bg-[#C7A46B] px-5 py-3 text-xs font-semibold uppercase tracking-[0.15em] text-[#090909]">Apply filters</button><Link href="/admin/orders" className="border border-[#B99A68]/40 px-4 py-3 text-xs uppercase tracking-wider text-[#D9BD8D]">Reset</Link></div>
        </form>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-[#A7A198]">{total} matching orders · Page {page} of {totalPages} · {pageSize} per page</p><div className="flex items-center gap-4"><p className="text-xs text-[#777168]">Delivered sales: {deliveredTotals._count._all} orders</p><Link href={queryString(1).replace("/admin/orders","/api/admin/orders/export")} className="border border-[#B99A68]/40 px-4 py-2 text-xs uppercase tracking-wider text-[#D9BD8D]">Export CSV</Link></div></div>
        <div className="mt-4 overflow-x-auto border border-[#B99A68]/25">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-[#171512] text-[10px] uppercase tracking-[0.16em] text-[#B99A68]"><tr><th className="px-5 py-4 font-medium">Sr. No.</th><th className="px-5 py-4 font-medium">Order</th><th className="px-5 py-4 font-medium">Customer</th><th className="px-5 py-4 font-medium">Supplier</th><th className="px-5 py-4 font-medium">Date</th><th className="px-5 py-4 font-medium">Payment</th><th className="px-5 py-4 font-medium">Status</th><th className="px-5 py-4 text-right font-medium">Total</th><th className="px-5 py-4 text-right font-medium">Action</th></tr></thead>
            <tbody>{orders.map((order, index) => {
              const names = actor.isOwner ? [...new Set(order.items.map((item) => item.sellerBusinessNameSnapshot || item.sellerNameSnapshot).filter(Boolean))] : [];
              return <tr key={order.id} className="border-t border-[#B99A68]/15 hover:bg-[#15130F]">
                <td className="px-5 py-4 tabular-nums text-[#A7A198]">{(page - 1) * pageSize + index + 1}</td>
                <td className="px-5 py-4"><Link href={`/admin/orders/${order.id}`} className="font-medium text-[#E8D8BD] underline-offset-4 hover:underline">{order.orderNumber}</Link>{order.isDemo && <span className="ml-2 border border-amber-500/40 px-1.5 py-0.5 text-[9px] uppercase text-amber-300">Demo</span>}</td>
                <td className="px-5 py-4 text-[#C5BFB5]"><div>{order.email}</div>{order.phone && <div className="mt-1 text-xs text-[#777168]">{order.phone}</div>}</td>
                <td className="px-5 py-4 text-xs text-[#A7A198]">{names.length ? names.join(", ") : "—"}</td>
                <td className="px-5 py-4 text-[#A7A198]">{new Intl.DateTimeFormat("en-IN",{dateStyle:"medium"}).format(order.placedAt)}</td>
                <td className="px-5 py-4 text-xs text-[#A7A198]">{order.paymentMethodLabel || "Not specified"}</td>
                <td className="px-5 py-4"><span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider ${STATUS_TONE[order.status] ?? "border-stone-500/40 text-stone-300"}`}>{label(order.status)}</span></td>
                <td className="px-5 py-4 text-right tabular-nums">{money(order.grandTotal)}</td>
                <td className="px-5 py-4 text-right"><Link href={`/admin/orders/${order.id}`} aria-label={`Manage order ${order.orderNumber}`} className="inline-flex items-center gap-2 border border-[#B99A68]/50 px-3.5 py-2 text-[10px] uppercase tracking-[0.14em] text-[#E7C990] transition hover:border-[#E7C990] hover:bg-[#B99A68]/10">Manage <span aria-hidden="true">→</span></Link></td>
              </tr>;
            })}
            {orders.length === 0 && <tr><td colSpan={9} className="px-5 py-14 text-center text-[#A7A198]">No matching orders found.</td></tr>}</tbody>
          </table>
        </div>
        <div className="mt-6 flex items-center justify-between"><Link aria-disabled={page <= 1} href={queryString(Math.max(1,page-1))} className={`border border-[#B99A68]/35 px-5 py-3 text-xs uppercase tracking-wider ${page <= 1 ? "pointer-events-none opacity-30" : "text-[#D9BD8D]"}`}>Previous</Link><span className="text-xs text-[#777168]">Showing {total ? (page-1)*pageSize+1 : 0}–{Math.min(page*pageSize,total)} of {total}</span><Link aria-disabled={page >= totalPages} href={queryString(Math.min(totalPages,page+1))} className={`border border-[#B99A68]/35 px-5 py-3 text-xs uppercase tracking-wider ${page >= totalPages ? "pointer-events-none opacity-30" : "text-[#D9BD8D]"}`}>Next</Link></div>
      </div>
    </main>
  );
}
