import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";

function money(value: { toString(): string } | number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value.toString()));
}
function statusLabel(status: string) {
  return status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function Stat({ label, value, hint, href }: { label: string; value: string | number; hint: string; href: string }) {
  return <Link href={href} className="group border border-[#B99A68]/20 bg-[#111110] p-5 transition hover:border-[#B99A68]/60">
    <p className="text-[10px] uppercase tracking-[0.18em] text-[#A7A198]">{label}</p>
    <p className="mt-3 font-display text-3xl text-[#D9BD8D]">{value}</p>
    <p className="mt-2 text-xs text-[#777168]">{hint}</p>
  </Link>;
}

export default async function OwnerDashboardPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login");

  const [
    totalOrders, pendingOrders, activeProducts, draftProducts, totalProducts,
    categories, suppliers, customers, capturedPayments, pendingPayments,
    variants, recentOrders,
  ] = await Promise.all([
    db.order.count(),
    db.order.count({ where: { status: "PENDING_CONFIRMATION" } }),
    db.product.count({ where: { status: "ACTIVE", deletedAt: null } }),
    db.product.count({ where: { status: "DRAFT", deletedAt: null } }),
    db.product.count({ where: { deletedAt: null } }),
    db.category.count(),
    db.seller.count(),
    db.user.count({ where: { role: "CUSTOMER", isActive: true } }),
    db.payment.aggregate({ where: { status: "CAPTURED" }, _sum: { amount: true } }),
    db.payment.count({ where: { status: { in: ["CREATED", "PROCESSING", "COD_PENDING"] } } }),
    db.productVariant.findMany({ where: { isActive: true }, select: { stock: true, lowStockThreshold: true }, take: 10000 }),
    db.order.findMany({ orderBy: { placedAt: "desc" }, take: 8, select: { id: true, orderNumber: true, email: true, status: true, grandTotal: true, placedAt: true } }),
  ]);

  const lowStock = variants.filter((variant) => variant.stock <= variant.lowStockThreshold).length;
  const stockUnits = variants.reduce((total, variant) => total + variant.stock, 0);
  const revenue = capturedPayments._sum.amount ?? 0;

  return <main className="min-h-screen bg-[#090909] text-[#F5F0E7]">
    <div className="mx-auto max-w-7xl px-5 py-9 sm:px-7 lg:px-9">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="mb-2 text-[10px] uppercase tracking-[0.28em] text-[#B99A68]">Store overview</p>
          <h1 className="font-display text-4xl sm:text-5xl">Good day{owner.name ? `, ${owner.name.split(" ")[0]}` : ""}</h1>
          <p className="mt-3 text-sm text-[#A7A198]">Signed in as {owner.email}. Your store at a glance.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/admin/products#product-form" className="bg-[#C7A46B] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-black hover:bg-[#D8B77E]">+ Add product</Link>
          <Link href="/admin/orders" className="border border-[#B99A68]/40 px-5 py-3 text-xs uppercase tracking-wider text-[#D9BD8D] hover:border-[#D9BD8D]">View orders</Link>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Captured payments" value={money(revenue)} hint="Verified captured payment records" href="/admin/orders"/>
        <Stat label="Total orders" value={totalOrders.toLocaleString("en-IN")} hint={`${pendingOrders} awaiting confirmation`} href="/admin/orders"/>
        <Stat label="Active products" value={activeProducts.toLocaleString("en-IN")} hint={`${draftProducts} drafts · ${totalProducts} total`} href="/admin/products"/>
        <Stat label="Customers" value={customers.toLocaleString("en-IN")} hint="Active customer accounts" href="/admin/orders"/>
        <Stat label="Pending payments" value={pendingPayments.toLocaleString("en-IN")} hint="Created, processing or COD pending" href="/admin/orders"/>
        <Stat label="Low-stock variants" value={lowStock.toLocaleString("en-IN")} hint={`${stockUnits.toLocaleString("en-IN")} sellable units across active variants`} href="/admin/products"/>
        <Stat label="Categories" value={categories.toLocaleString("en-IN")} hint="Store catalogue structure" href="/admin/categories"/>
        <Stat label="Suppliers" value={suppliers.toLocaleString("en-IN")} hint="Internal supplier records" href="/admin/sellers"/>
      </section>

      <section className="mt-10 grid gap-6 xl:grid-cols-[1.4fr_0.6fr]">
        <div className="min-w-0">
          <div className="mb-4 flex items-end justify-between gap-4">
            <div><p className="mb-1 text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Live database records</p><h2 className="font-display text-3xl">Recent orders</h2></div>
            <Link href="/admin/orders" className="text-xs text-[#D9BD8D] underline underline-offset-4">All orders</Link>
          </div>
          <div className="overflow-x-auto border border-[#B99A68]/20">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-[#171512] text-[10px] uppercase tracking-[0.16em] text-[#B99A68]"><tr><th className="px-4 py-3">Order</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Total</th></tr></thead>
              <tbody>{recentOrders.map((order) => <tr key={order.id} className="border-t border-[#B99A68]/15 hover:bg-white/[0.02]">
                <td className="px-4 py-4"><Link href={`/admin/orders/${order.id}`} className="text-[#E8D8BD] underline-offset-4 hover:underline">{order.orderNumber}</Link></td>
                <td className="px-4 py-4 text-[#C5BFB5]">{order.email}</td>
                <td className="px-4 py-4 text-[#A7A198]">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(order.placedAt)}</td>
                <td className="px-4 py-4 text-[#D9BD8D]">{statusLabel(order.status)}</td>
                <td className="px-4 py-4 text-right tabular-nums">{money(order.grandTotal)}</td>
              </tr>)}
              {recentOrders.length === 0 && <tr><td colSpan={5} className="px-4 py-12 text-center text-[#A7A198]">No orders have been placed yet.</td></tr>}</tbody>
            </table>
          </div>
        </div>

        <aside className="border border-[#B99A68]/20 bg-[#111110] p-5">
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Quick management</p>
          <div className="mt-4 divide-y divide-[#B99A68]/15">
            {[
              ["Add / edit products", "/admin/products"],
              ["Manage categories", "/admin/categories"],
              ["Confirm new orders", "/admin/orders"],
              ["Manage suppliers", "/admin/sellers"],
              ["Supplier pickup addresses", "/admin/shipping/pickup-addresses"],
              ["Product-supplier mapping", "/admin/seller-products"],
              ["Admin profile", "/admin/profile"],
            ].map(([label, href]) => <Link key={href} href={href!} className="flex items-center justify-between gap-3 py-3 text-sm text-[#D6CFC4] transition hover:text-[#E7C990]"><span>{label}</span><span className="text-[#B99A68]">→</span></Link>)}
          </div>
          <p className="mt-5 border-t border-[#B99A68]/15 pt-4 text-[11px] leading-5 text-[#777168]">Revenue above includes only payments marked CAPTURED. COD collections are not counted as captured online revenue.</p>
        </aside>
      </section>
      <p className="mt-10 border-t border-[#B99A68]/15 pt-5 text-[10px] text-[#716B62]">JEEVA private administration · Live figures are read from PostgreSQL.</p>
    </div>
  </main>;
}
