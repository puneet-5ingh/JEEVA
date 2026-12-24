import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { RANGE_OPTIONS, loadSellerDashboard } from "@/lib/seller-dashboard";
import { NotLinked, PageHeader, card, dayLabel, inr, label, panel, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Finance & earnings", robots: { index: false, follow: false } };

const ENTRY_LABEL: Record<string, string> = {
  ACCRUAL: "Earning added",
  EXCESS_DEDUCTION: "Deduction",
  RETURN_REVERSAL: "Return reversal",
  EXCESS_REVERSAL: "Deduction reversed",
  PAYOUT: "Payout",
  ADJUSTMENT: "Adjustment",
};

// Shows net earnings and the amount JEEVA charged. The commission rate is never shown; it is set by admin.
export default async function FinancePage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const seller = await resolveSellerPage("/seller/finance");
  if (!seller) return <NotLinked />;
  const { range } = await searchParams;
  const days = (RANGE_OPTIONS as readonly number[]).includes(Number(range)) ? Number(range) : 30;

  const [data, entries] = await Promise.all([
    loadSellerDashboard(seller.id, days),
    db.sellerLedgerEntry.findMany({ where: { sellerId: seller.id }, orderBy: { createdAt: "desc" }, take: 25, select: { id: true, entryType: true, amount: true, description: true, createdAt: true } }),
  ]);
  const k = data.kpis;
  const charged = Math.max(0, k.totalSales - k.totalEarnings);

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Finance & earnings" description="What you earned on your sales, what JEEVA charged as marketplace commission and charges (amount only), and what is paid out. Figures are calculated from the ledger and cannot be edited.">
          <nav aria-label="Date range" className="flex flex-wrap gap-2">
            {RANGE_OPTIONS.map((option) => (
              <Link key={option} href={`/seller/finance?range=${option}`} className={`border px-3 py-1.5 text-[11px] uppercase tracking-[0.14em] ${option === days ? "border-[#0A0A0A] text-[#0A0A0A]" : "border-black/15 text-[#5C5C5C]"}`}>{option === 365 ? "1 year" : `${option}d`}</Link>
            ))}
          </nav>
        </PageHeader>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className={card}><p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Gross sales</p><p className="mt-2 font-display text-2xl">{inr(k.totalSales)}</p></div>
          <div className={card}><p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Commission and charges</p><p className="mt-2 font-display text-2xl">{inr(charged)}</p><p className="mt-2 text-[11px] text-[#8A8A8A]">Amount only, as set by JEEVA</p></div>
          <div className={card}><p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Net earnings</p><p className="mt-2 font-display text-2xl">{inr(k.totalEarnings)}</p></div>
          <div className={card}><p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Available balance</p><p className="mt-2 font-display text-2xl">{inr(k.availableBalance)}</p><p className="mt-2 text-[11px] text-[#8A8A8A]">Pending payout: {inr(k.pendingPayout)}</p></div>
        </section>
        <section className={panel}>
          <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Recent ledger entries</p>
          {entries.length ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-xs">
                <thead className="text-[9px] uppercase tracking-wider text-[#0A0A0A]"><tr><th className="pb-3 pr-4">Date</th><th className="pb-3 pr-4">Type</th><th className="pb-3 pr-4">Note</th><th className="pb-3 text-right">Amount</th></tr></thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e.id} className="border-t border-black/10 transition hover:bg-black/[0.03]">
                      <td className="py-2 pr-4 text-[#5C5C5C]">{dayLabel(e.createdAt)}</td>
                      <td className="py-2 pr-4 text-[#0A0A0A]">{ENTRY_LABEL[e.entryType] ?? label(e.entryType)}</td>
                      <td className="py-2 pr-4 text-[#8A8A8A]">{e.description ?? "—"}</td>
                      <td className={`py-2 text-right tabular-nums ${Number(e.amount) < 0 ? "text-rose-800" : "text-emerald-800"}`}>{inr(Number(e.amount))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="mt-4 text-sm text-[#8A8A8A]">No ledger entries yet.</p>}
        </section>
      </div>
    </main>
  );
}
