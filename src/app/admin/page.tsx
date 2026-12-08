import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import OwnerDashboardActions from "@/components/admin/OwnerDashboardActions";

export const dynamic = "force-dynamic";

function money(value: { toString(): string }) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value.toString()));
}

function statusLabel(status: string) {
  return status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default async function OwnerDashboardPage() {
  const owner = await getOwnerSession();

  if (!owner) redirect("/admin/login");

  const [totalOrders, awaitingConfirmation, recentOrders] = await Promise.all([
    db.order.count(),
    db.order.count({ where: { status: "PENDING_CONFIRMATION" } }),
    db.order.findMany({
      orderBy: { placedAt: "desc" },
      take: 8,
      select: {
        id: true,
        orderNumber: true,
        email: true,
        status: true,
        grandTotal: true,
        placedAt: true,
      },
    }),
  ]);

  return (
    <main className="min-h-screen bg-[#090909] text-[#F5F0E7]">
      <header className="border-b border-[#B99A68]/25">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-5 px-5 py-6">
          <div>
            <Link href="/" className="font-display text-3xl tracking-[0.2em]">JEEVA</Link>
            <p className="mt-1 text-[10px] uppercase tracking-[0.28em] text-[#B99A68]">
              Owner administration
            </p>
          </div>
          <OwnerDashboardActions />
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10">
        <div className="mb-10">
          <p className="mb-2 text-xs uppercase tracking-[0.25em] text-[#B99A68]">
            Store overview
          </p>
          <h1 className="font-display text-4xl sm:text-5xl">Welcome back</h1>
          <p className="mt-3 text-sm text-[#A7A198]">
            Signed in as {owner.email}
          </p>
        </div>

        <div className="mb-8 flex flex-wrap gap-3">
          <Link href="/admin/profile" className="border border-[#B99A68]/40 bg-[#111111] px-5 py-3 text-xs uppercase tracking-[0.16em] text-[#D9BD8D] transition hover:border-[#C7A46B]">My admin profile →</Link>
          <Link
            href="/admin/shipping/pickup-addresses"
            className="border border-[#B99A68]/40 bg-[#111111] px-5 py-3 text-xs uppercase tracking-[0.16em] text-[#D9BD8D] transition hover:border-[#C7A46B]"
          >
            Manage pickup addresses â†’
          </Link>          <Link
            href="/admin/products"
            className="border border-[#B99A68]/40 bg-[#111111] px-5 py-3 text-xs uppercase tracking-[0.16em] text-[#D9BD8D] transition hover:border-[#C7A46B]"
          >
            Manage products →
          </Link>
          <Link
            href="/admin/categories"
            className="border border-[#B99A68]/40 bg-[#111111] px-5 py-3 text-xs uppercase tracking-[0.16em] text-[#D9BD8D] transition hover:border-[#C7A46B]"
          >
            Manage categories â†’
          </Link>
        </div>
        <section className="grid gap-5 sm:grid-cols-2">
          <div className="border border-[#B99A68]/25 bg-[#111111] p-7">
            <p className="text-xs uppercase tracking-[0.2em] text-[#A7A198]">
              Total orders
            </p>
            <p className="mt-4 font-display text-5xl text-[#D9BD8D]">
              {totalOrders}
            </p>
            <p className="mt-3 text-xs text-[#777168]">All orders recorded in the database</p>
          </div>

          <div className="border border-[#B99A68]/25 bg-[#111111] p-7">
            <p className="text-xs uppercase tracking-[0.2em] text-[#A7A198]">
              Awaiting confirmation
            </p>
            <p className="mt-4 font-display text-5xl text-[#D9BD8D]">
              {awaitingConfirmation}
            </p>
            <p className="mt-3 text-xs text-[#777168]">Orders requiring owner attention</p>
          </div>
        </section>

        <section className="mt-12">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="mb-2 text-xs uppercase tracking-[0.2em] text-[#B99A68]">
                Live database records
              </p>
              <h2 className="font-display text-3xl">Recent orders</h2>
            </div>
            <span className="text-xs text-[#777168]">Latest 8</span>
          </div>

          <div className="overflow-x-auto border border-[#B99A68]/25">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-[#171512] text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
                <tr>
                  <th className="px-5 py-4 font-medium">Order</th>
                  <th className="px-5 py-4 font-medium">Customer</th>
                  <th className="px-5 py-4 font-medium">Date</th>
                  <th className="px-5 py-4 font-medium">Status</th>
                  <th className="px-5 py-4 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {recentOrders.map((order) => (
                  <tr key={order.id} className="border-t border-[#B99A68]/15">
                    <td className="px-5 py-4 font-medium text-[#E8D8BD]">
                      {order.orderNumber}
                    </td>
                    <td className="px-5 py-4 text-[#C5BFB5]">{order.email}</td>
                    <td className="px-5 py-4 text-[#A7A198]">
                      {new Intl.DateTimeFormat("en-IN", {
                        dateStyle: "medium",
                      }).format(order.placedAt)}
                    </td>
                    <td className="px-5 py-4 text-[#D9BD8D]">
                      {statusLabel(order.status)}
                    </td>
                    <td className="px-5 py-4 text-right tabular-nums">
                      {money(order.grandTotal)}
                    </td>
                  </tr>
                ))}
                {recentOrders.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-12 text-center text-[#A7A198]">
                      No orders have been placed yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <p className="mt-10 border-t border-[#B99A68]/20 pt-5 text-xs text-[#777168]">
          JEEVA private administration Ã‚Â· Store data is loaded directly from PostgreSQL.
        </p>
      </div>
    </main>
  );
}



