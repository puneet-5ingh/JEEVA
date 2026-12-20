import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { NotLinked, PageHeader, dayLabel, label, panel, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Returns · JEEVA Seller", robots: { index: false, follow: false } };

const TABS = [
  { key: "ALL", label: "All" },
  { key: "REQUESTED", label: "New requests" },
  { key: "APPROVED", label: "Approved" },
  { key: "IN_TRANSIT", label: "In transit" },
  { key: "RECEIVED", label: "Received" },
  { key: "COMPLETED", label: "Completed" },
  { key: "REJECTED", label: "Rejected" },
] as const;

// Returns for this seller's own order items only. Refunds stay with JEEVA's policy and admin roles.
export default async function ReturnsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const seller = await resolveSellerPage("/seller/returns");
  if (!seller) return <NotLinked />;
  const { status } = await searchParams;
  const active = TABS.find((t) => t.key === status)?.key ?? "ALL";

  const [returns, counts] = await Promise.all([
    db.returnRequest.findMany({
      where: { orderItem: { sellerId: seller.id }, ...(active === "ALL" ? {} : { status: active }) },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true, quantity: true, reason: true, status: true, createdAt: true,
        orderItem: { select: { titleSnapshot: true, skuSnapshot: true, order: { select: { orderNumber: true } } } },
      },
    }),
    db.returnRequest.groupBy({ by: ["status"], where: { orderItem: { sellerId: seller.id } }, _count: { _all: true } }),
  ]);
  const countFor = (key: string) => (key === "ALL" ? counts.reduce((s, c) => s + c._count._all, 0) : counts.find((c) => c.status === key)?._count._all ?? 0);

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Returns" description="Return requests for your products. JEEVA reviews each request and decides refunds under its return policy." />
        <nav aria-label="Return status" className="flex flex-wrap gap-2">
          {TABS.map((t) => (
            <Link key={t.key} href={t.key === "ALL" ? "/seller/returns" : `/seller/returns?status=${t.key}`} aria-current={t.key === active ? "page" : undefined} className={`border px-3 py-1.5 text-xs transition ${t.key === active ? "border-[#E7C990] bg-[#B99A68]/15 text-[#E7C990]" : "border-white/15 text-[#A7A198] hover:border-[#B99A68]/50"}`}>
              {t.label} <span className="ml-1 text-[#B99A68]">{countFor(t.key)}</span>
            </Link>
          ))}
        </nav>
        <section className={panel}>
          {returns.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]"><tr><th className="pb-3 pr-4">Order</th><th className="pb-3 pr-4">Product</th><th className="pb-3 pr-4 text-right">Qty</th><th className="pb-3 pr-4">Reason</th><th className="pb-3 pr-4">Status</th><th className="pb-3">Requested</th></tr></thead>
                <tbody>
                  {returns.map((r) => (
                    <tr key={r.id} className="border-t border-white/10 align-top transition hover:bg-white/[0.03]">
                      <td className="py-3 pr-4 text-[#E7DCCB]">{r.orderItem.order.orderNumber}</td>
                      <td className="py-3 pr-4 text-[#A7A198]">{r.orderItem.titleSnapshot} <span className="block text-[10px] text-[#777168]">{r.orderItem.skuSnapshot}</span></td>
                      <td className="py-3 pr-4 text-right tabular-nums">{r.quantity}</td>
                      <td className="py-3 pr-4 text-[#A7A198]">{r.reason}</td>
                      <td className="py-3 pr-4 text-[#C9A46B]">{label(r.status)}</td>
                      <td className="py-3 text-[#A7A198]">{dayLabel(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="py-8 text-center text-sm text-[#777168]">No return requests in this state.</p>}
        </section>
      </div>
    </main>
  );
}
