import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { loadMarketplaceHealth } from "@/lib/marketplace-health";
import ProfitSimulator from "@/components/admin/ProfitSimulator";

export const dynamic = "force-dynamic";
export const metadata = { title: "Marketplace health", robots: { index: false, follow: false } };

const RANGES = [7, 30, 90] as const;
const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
const pct = (value: number | null) => (value === null ? "—" : `${(value * 100).toFixed(1)}%`);

function Kpi({ title, value, hint }: { title: string; value: string; hint: string }) {
  return (
    <div className="border border-[#B99A68]/20 bg-[#111110] p-4">
      <p className="text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">{title}</p>
      <p className="mt-2 font-display text-2xl text-[#F5F0E7]">{value}</p>
      <p className="mt-2 text-[11px] text-[#777168]">{hint}</p>
    </div>
  );
}

export default async function MarketplaceHealthPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  if (!(await getOwnerSession())) {
    redirect((await getAdminSession()) ? "/admin/staff-home?denied=1" : "/admin/login?next=%2Fadmin%2Fmarketplace");
  }
  const params = await searchParams;
  const days = (RANGES as readonly number[]).includes(Number(params.range)) ? Number(params.range) : 30;
  const { kpis, categoryRows, sellerRows, signals } = await loadMarketplaceHealth(days);
  const high = signals.filter((s) => s.severity === "high").length;

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Overview" title="Marketplace health" description="GMV, return and dispute rates, seller-wise and category-wise performance, fraud signals and a profit simulator. Demo orders are excluded." />

      <nav aria-label="Period" className="flex flex-wrap gap-2">
        {RANGES.map((r) => (
          <Link key={r} href={`/admin/marketplace?range=${r}`} aria-current={r === days ? "page" : undefined} className={`border px-4 py-2 text-[10px] uppercase tracking-[0.18em] ${r === days ? "border-[#E7C990] bg-[#E7C990]/10 text-[#E7C990]" : "border-[#B99A68]/25 text-[#A7A198]"}`}>
            {r} days
          </Link>
        ))}
      </nav>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi title="GMV" value={inr(kpis.gmv)} hint={`Order value excluding cancellations · last ${days} days`} />
        <Kpi title="Orders" value={kpis.orders.toLocaleString("en-IN")} hint="Non-cancelled orders" />
        <Kpi title="Active sellers" value={`${kpis.activeSellers} / ${kpis.totalActiveSellers}`} hint="Sellers with an order in the period / approved sellers" />
        <Kpi title="Return rate" value={pct(kpis.returnRate)} hint="Returned items ÷ delivered items" />
        <Kpi title="Dispute rate" value={pct(kpis.disputeRate)} hint={`${kpis.disputesOpened} disputes ÷ orders`} />
        <Kpi title="Seller cancellations" value={pct(kpis.sellerCancelRate)} hint="Seller orders the seller asked to cancel" />
        <Kpi title="Average rating" value={kpis.averageRating === null ? "No reviews" : `${kpis.averageRating.toFixed(2)} ★`} hint={`${kpis.reviewCount} published reviews, all time`} />
        <Kpi title="Fraud signals" value={String(signals.length)} hint={high ? `${high} high priority` : "Nothing high priority"} />
      </section>

      <section className="border border-[#B99A68]/20 bg-[#111110] p-5">
        <h2 className="font-display text-2xl">Fraud & risk signals</h2>
        <p className="mt-1 text-xs text-[#A7A198]">Signals to check by hand, not proof of fraud. Nobody is blocked automatically. Card details are never stored on JEEVA, so repeated use of one card is checked in the Razorpay dashboard.</p>
        {signals.length === 0 ? <p className="mt-4 text-sm text-emerald-300">No risk signals right now.</p> : (
          <ul className="mt-4 divide-y divide-white/10">
            {signals.map((s, i) => (
              <li key={`${s.kind}-${i}`} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className={s.severity === "high" ? "text-red-300" : "text-amber-300"}><span className="mr-2 text-[10px] uppercase tracking-[0.14em]">{s.severity}</span>{s.title}</p>
                  <p className="mt-1 break-words text-xs text-[#D6CFC4]">{s.detail}</p>
                </div>
                {s.href && <Link href={s.href} className="text-xs text-[#E7C990] underline-offset-4 hover:underline">Open</Link>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="overflow-x-auto border border-[#B99A68]/20 bg-[#111110] p-5">
        <h2 className="font-display text-2xl">Seller performance</h2>
        <p className="mt-1 text-xs text-[#A7A198]">Top 25 sellers by sales in the period. On-time dispatch and rating use the last 90 days, like the Trusted Seller badge.</p>
        {sellerRows.length === 0 ? <p className="mt-4 text-sm text-[#A7A198]">No seller sales in this period.</p> : (
          <table className="mt-4 w-full min-w-[820px] text-left text-sm">
            <thead className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
              <tr className="border-b border-[#B99A68]/20"><th className="py-2 pr-3 font-normal">Sr. No.</th><th className="py-2 pr-3 font-normal">Seller</th><th className="py-2 pr-3 text-right font-normal">Sales</th><th className="py-2 pr-3 text-right font-normal">Units</th><th className="py-2 pr-3 text-right font-normal">Return rate</th><th className="py-2 pr-3 text-right font-normal">Disputes</th><th className="py-2 pr-3 text-right font-normal">On-time</th><th className="py-2 pr-3 text-right font-normal">Rating</th><th className="py-2 font-normal">Badge</th></tr>
            </thead>
            <tbody>
              {sellerRows.map((s, i) => (
                <tr key={s.id} className="border-b border-white/5">
                  <td className="py-2 pr-3 tabular-nums text-[#777168]">{i + 1}</td>
                  <td className="py-2 pr-3">{s.name}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{inr(s.sales)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{s.units}</td>
                  <td className={`py-2 pr-3 text-right tabular-nums ${s.returnRate !== null && s.returnRate > 0.1 ? "text-amber-300" : ""}`}>{pct(s.returnRate)}</td>
                  <td className={`py-2 pr-3 text-right tabular-nums ${s.disputes > 0 ? "text-amber-300" : ""}`}>{s.disputes}</td>
                  <td className={`py-2 pr-3 text-right tabular-nums ${s.onTimeRate !== null && s.onTimeRate < 0.9 ? "text-amber-300" : ""}`}>{pct(s.onTimeRate)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{s.reviewAverage === null ? "—" : `${s.reviewAverage.toFixed(1)} ★`}</td>
                  <td className="py-2 text-xs">{s.trusted ? <span className="text-[#E7C990]">Trusted Seller</span> : <span className="text-[#777168]">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <ProfitSimulator />

      <section className="overflow-x-auto border border-[#B99A68]/20 bg-[#111110] p-5">
        <h2 className="font-display text-2xl">Category performance</h2>
        {categoryRows.length === 0 ? <p className="mt-4 text-sm text-[#A7A198]">No sales in this period.</p> : (
          <table className="mt-4 w-full min-w-[600px] text-left text-sm">
            <thead className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
              <tr className="border-b border-[#B99A68]/20"><th className="py-2 pr-3 font-normal">Sr. No.</th><th className="py-2 pr-3 font-normal">Category</th><th className="py-2 pr-3 text-right font-normal">Revenue</th><th className="py-2 pr-3 text-right font-normal">Units</th><th className="py-2 pr-3 text-right font-normal">Returned</th><th className="py-2 text-right font-normal">Return rate</th></tr>
            </thead>
            <tbody>
              {categoryRows.map((c, i) => (
                <tr key={c.name} className="border-b border-white/5">
                  <td className="py-2 pr-3 tabular-nums text-[#777168]">{i + 1}</td>
                  <td className="py-2 pr-3">{c.name}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{inr(c.revenue)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{c.units}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{c.returned}</td>
                  <td className={`py-2 text-right tabular-nums ${c.units && c.returned / c.units > 0.1 ? "text-amber-300" : ""}`}>{pct(c.units ? c.returned / c.units : null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
