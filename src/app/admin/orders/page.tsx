import Link from "next/link";
import { db } from "@/lib/db";
import { requirePagePermission } from "@/lib/admin-page-guard";

export const dynamic = "force-dynamic";

const statuses = ["ORDER_PLACED","PENDING_CONFIRMATION","CONFIRMED","PROCESSING","PACKING","SHIPPED","OUT_FOR_DELIVERY","DELIVERED","CANCELLED","RETURN_REQUESTED","RETURNED","REFUNDED"];
const pageSize = 25;

function label(value: string) {
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function money(value: { toString(): string } | number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value.toString()));
}
function validDate(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export default async function AdminOrdersPage({ searchParams }: {
  searchParams: Promise<{ q?: string; status?: string; payment?: string; supplier?: string; from?: string; to?: string; page?: string; sort?: string }>;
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
  const where = {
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
    db.order.groupBy({ by: ["status"], _count: { _all: true } }),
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
    if (nextPage > 1) next.set("page", String(nextPage));
    return "/admin/orders" + (next.size ? "?" + next.toString() : "");
  };

  return (
    <main className="min-h-screen bg-[#090909] text-[#F5F0E7]">
      <header className="border-b border-[#B99A68]/25"><div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-6">
        <Link href="/admin" className="font-display text-3xl tracking-[0.2em]">JEEVA</Link>
        <Link href="/admin" className="text-xs uppercase tracking-[0.15em] text-[#D9BD8D]">Owner dashboard</Link>
      </div></header>
      <div className="mx-auto max-w-7xl px-5 py-10">
        <p className="mb-2 text-xs uppercase tracking-[0.25em] text-[#B99A68]">Store operations</p>
        <h1 className="font-display text-4xl sm:text-5xl">Order management</h1>
        <p className="mt-3 text-sm text-[#A7A198]">All orders · Live database records · INR</p>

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
          <input type="search" name="q" defaultValue={query} placeholder="Order number, email or phone" className="min-w-0 border border-[#49433A] bg-[#090909] px-4 py-3 text-sm text-white outline-none focus:border-[#C7A46B]" />
          <select name="status" defaultValue={status ?? ""} className="border border-[#49433A] bg-[#090909] px-4 py-3 text-sm text-white"><option value="">All order statuses</option>{statuses.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select>
          <select name="payment" defaultValue={payment} className="border border-[#49433A] bg-[#090909] px-4 py-3 text-sm text-white"><option value="">All payment methods</option><option value="COD">Cash on delivery</option><option value="Razorpay">Razorpay / prepaid</option><option value="UPI">UPI</option><option value="Card">Card</option></select>
          <select name="supplier" defaultValue={supplier} className="border border-[#49433A] bg-[#090909] px-4 py-3 text-sm text-white"><option value="">All suppliers</option>{(actor.isOwner ? suppliers : []).map((item) => <option key={item.id} value={item.id}>{item.businessName || item.name}</option>)}</select>
          <label className="text-xs text-[#A7A198]">From date<input type="date" name="from" defaultValue={params.from ?? ""} className="mt-2 w-full border border-[#49433A] bg-[#090909] px-3 py-3 text-sm text-white" /></label>
          <label className="text-xs text-[#A7A198]">To date<input type="date" name="to" defaultValue={params.to ?? ""} className="mt-2 w-full border border-[#49433A] bg-[#090909] px-3 py-3 text-sm text-white" /></label>
          <select name="sort" defaultValue={sort} className="border border-[#49433A] bg-[#090909] px-4 py-3 text-sm text-white"><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="amount_high">Highest amount</option><option value="amount_low">Lowest amount</option></select>
          <div className="flex gap-2"><button className="flex-1 bg-[#C7A46B] px-5 py-3 text-xs font-semibold uppercase tracking-[0.15em] text-[#090909]">Apply filters</button><Link href="/admin/orders" className="border border-[#B99A68]/40 px-4 py-3 text-xs uppercase tracking-wider text-[#D9BD8D]">Reset</Link></div>
        </form>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-[#A7A198]">{total} matching orders · Page {page} of {totalPages} · {pageSize} per page</p><div className="flex items-center gap-4"><p className="text-xs text-[#777168]">Delivered sales: {deliveredTotals._count._all} orders</p><Link href={queryString(1).replace("/admin/orders","/api/admin/orders/export")} className="border border-[#B99A68]/40 px-4 py-2 text-xs uppercase tracking-wider text-[#D9BD8D]">Export CSV</Link></div></div>
        <div className="mt-4 overflow-x-auto border border-[#B99A68]/25">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="bg-[#171512] text-[10px] uppercase tracking-[0.16em] text-[#B99A68]"><tr><th className="px-5 py-4 font-medium">Order</th><th className="px-5 py-4 font-medium">Customer</th><th className="px-5 py-4 font-medium">Supplier</th><th className="px-5 py-4 font-medium">Date</th><th className="px-5 py-4 font-medium">Payment</th><th className="px-5 py-4 font-medium">Status</th><th className="px-5 py-4 text-right font-medium">Total</th><th className="px-5 py-4 text-right font-medium">Action</th></tr></thead>
            <tbody>{orders.map((order) => {
              const names = actor.isOwner ? [...new Set(order.items.map((item) => item.sellerBusinessNameSnapshot || item.sellerNameSnapshot).filter(Boolean))] : [];
              return <tr key={order.id} className="border-t border-[#B99A68]/15 hover:bg-[#15130F]">
                <td className="px-5 py-4"><span className="font-medium text-[#E8D8BD]">{order.orderNumber}</span>{order.isDemo && <span className="ml-2 text-[9px] uppercase text-amber-400">Demo</span>}</td>
                <td className="px-5 py-4 text-[#C5BFB5]"><div>{order.email}</div>{order.phone && <div className="mt-1 text-xs text-[#777168]">{order.phone}</div>}</td>
                <td className="px-5 py-4 text-xs text-[#A7A198]">{names.length ? names.join(", ") : "—"}</td>
                <td className="px-5 py-4 text-[#A7A198]">{new Intl.DateTimeFormat("en-IN",{dateStyle:"medium"}).format(order.placedAt)}</td>
                <td className="px-5 py-4 text-xs text-[#A7A198]">{order.paymentMethodLabel || "Not specified"}</td>
                <td className="px-5 py-4 text-[#D9BD8D]">{label(order.status)}</td>
                <td className="px-5 py-4 text-right tabular-nums">{money(order.grandTotal)}</td>
                <td className="px-5 py-4 text-right"><Link href={`/admin/orders/${order.id}`} className="text-xs uppercase tracking-[0.12em] text-[#D9BD8D] underline underline-offset-4">Manage</Link></td>
              </tr>;
            })}
            {orders.length === 0 && <tr><td colSpan={8} className="px-5 py-14 text-center text-[#A7A198]">No matching orders found.</td></tr>}</tbody>
          </table>
        </div>
        <div className="mt-6 flex items-center justify-between"><Link aria-disabled={page <= 1} href={queryString(Math.max(1,page-1))} className={`border border-[#B99A68]/35 px-5 py-3 text-xs uppercase tracking-wider ${page <= 1 ? "pointer-events-none opacity-30" : "text-[#D9BD8D]"}`}>Previous</Link><span className="text-xs text-[#777168]">Showing {total ? (page-1)*pageSize+1 : 0}–{Math.min(page*pageSize,total)} of {total}</span><Link aria-disabled={page >= totalPages} href={queryString(Math.min(totalPages,page+1))} className={`border border-[#B99A68]/35 px-5 py-3 text-xs uppercase tracking-wider ${page >= totalPages ? "pointer-events-none opacity-30" : "text-[#D9BD8D]"}`}>Next</Link></div>
      </div>
    </main>
  );
}
