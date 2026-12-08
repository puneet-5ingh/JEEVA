import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";

const statuses = [
  "ORDER_PLACED",
  "PENDING_CONFIRMATION",
  "CONFIRMED",
  "PROCESSING",
  "PACKING",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
  "RETURN_REQUESTED",
  "RETURNED",
  "REFUNDED",
];

function label(value: string) {
  return value.replaceAll("_", " ").toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function money(value: { toString(): string }) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(Number(value.toString()));
}

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Forders");

  const params = await searchParams;
  const query = (params.q ?? "").trim().slice(0, 100);
  const status = statuses.includes(params.status ?? "")
    ? params.status
    : undefined;

  const where = {
    ...(status ? { status: status as never } : {}),
    ...(query
      ? {
          OR: [
            { orderNumber: { contains: query, mode: "insensitive" as const } },
            { email: { contains: query, mode: "insensitive" as const } },
            { phone: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [orders, total] = await Promise.all([
    db.order.findMany({
      where,
      orderBy: { placedAt: "desc" },
      take: 100,
      select: {
        id: true,
        orderNumber: true,
        email: true,
        phone: true,
        status: true,
        grandTotal: true,
        placedAt: true,
        isDemo: true,
      },
    }),
    db.order.count({ where }),
  ]);

  return (
    <main className="min-h-screen bg-[#090909] text-[#F5F0E7]">
      <header className="border-b border-[#B99A68]/25">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-6">
          <Link href="/admin" className="font-display text-3xl tracking-[0.2em]">
            JEEVA
          </Link>
          <Link href="/admin" className="text-xs uppercase tracking-[0.15em] text-[#D9BD8D]">
            Owner dashboard
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10">
        <p className="mb-2 text-xs uppercase tracking-[0.25em] text-[#B99A68]">
          Store operations
        </p>
        <h1 className="font-display text-4xl sm:text-5xl">Order management</h1>
        <p className="mt-3 text-sm text-[#A7A198]">
          {total} matching orders Â· Showing up to 100 latest records
        </p>

        <form className="mt-8 grid gap-3 border border-[#B99A68]/25 bg-[#111111] p-5 sm:grid-cols-[1fr_240px_auto_auto]">
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Order number, email or phone"
            className="min-w-0 border border-[#49433A] bg-[#090909] px-4 py-3 text-sm text-white outline-none focus:border-[#C7A46B]"
          />
          <select
            name="status"
            defaultValue={status ?? ""}
            className="border border-[#49433A] bg-[#090909] px-4 py-3 text-sm text-white outline-none focus:border-[#C7A46B]"
          >
            <option value="">All statuses</option>
            {statuses.map((value) => (
              <option key={value} value={value}>{label(value)}</option>
            ))}
          </select>
          <button className="bg-[#C7A46B] px-6 py-3 text-xs font-semibold uppercase tracking-[0.15em] text-[#090909]">
            Search
          </button>
          <Link href="/admin/orders" className="border border-[#B99A68]/40 px-6 py-3 text-center text-xs uppercase tracking-[0.15em] text-[#D9BD8D]">
            Clear
          </Link>
        </form>

        <div className="mt-8 overflow-x-auto border border-[#B99A68]/25">
          <table className="w-full min-w-[850px] text-left text-sm">
            <thead className="bg-[#171512] text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
              <tr>
                <th className="px-5 py-4 font-medium">Order</th>
                <th className="px-5 py-4 font-medium">Customer</th>
                <th className="px-5 py-4 font-medium">Date</th>
                <th className="px-5 py-4 font-medium">Status</th>
                <th className="px-5 py-4 text-right font-medium">Total</th>
                <th className="px-5 py-4 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-t border-[#B99A68]/15">
                  <td className="px-5 py-4">
                    <span className="font-medium text-[#E8D8BD]">{order.orderNumber}</span>
                    {order.isDemo && (
                      <span className="ml-2 text-[9px] uppercase tracking-wider text-amber-400">Demo</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-[#C5BFB5]">
                    <div>{order.email}</div>
                    {order.phone && <div className="mt-1 text-xs text-[#777168]">{order.phone}</div>}
                  </td>
                  <td className="px-5 py-4 text-[#A7A198]">
                    {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(order.placedAt)}
                  </td>
                  <td className="px-5 py-4 text-[#D9BD8D]">{label(order.status)}</td>
                  <td className="px-5 py-4 text-right tabular-nums">{money(order.grandTotal)}</td>
                  <td className="px-5 py-4 text-right">
                    <Link
                      href={`/admin/orders/${order.id}`}
                      className="text-xs uppercase tracking-[0.12em] text-[#D9BD8D] underline underline-offset-4"
                    >
                      View order
                    </Link>
                  </td>
                </tr>
              ))}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-14 text-center text-[#A7A198]">
                    No matching orders found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <p className="mt-5 text-xs text-[#777168]">
          Search is limited to the latest 100 matching records. All amounts are in INR.
        </p>
      </div>
    </main>
  );
}