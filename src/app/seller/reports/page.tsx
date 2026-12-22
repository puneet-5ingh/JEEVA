import type { Metadata } from "next";
import Link from "next/link";
import { NotLinked, PageHeader, panel, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Reports", robots: { index: false, follow: false } };

const REPORTS = [
  { type: "orders", title: "Order items", text: "Every item sold in the period, with order status and line totals." },
  { type: "returns", title: "Return requests", text: "Return requests for your products and their current status." },
  { type: "ledger", title: "Earnings ledger", text: "Your earnings entries and payout movements. Commission rates are not included." },
  { type: "products", title: "Stock and products", text: "Current stock per SKU, with product status and low-stock thresholds." },
] as const;

const RANGES = [7, 30, 90, 365] as const;

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const seller = await resolveSellerPage("/seller/reports");
  if (!seller) return <NotLinked />;
  const { range } = await searchParams;
  const days = RANGES.includes(Number(range) as (typeof RANGES)[number]) ? Number(range) : 30;

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Reports & exports" description="Download CSV files of your own orders, returns, earnings and stock. Files open in Excel or Google Sheets." />
        <nav aria-label="Report period" className="flex flex-wrap gap-2">
          {RANGES.map((d) => (
            <Link key={d} href={`/seller/reports?range=${d}`} scroll={false} aria-current={d === days ? "page" : undefined} className={`border px-3 py-1.5 text-xs transition ${d === days ? "border-[#E7C990] bg-[#B99A68]/15 text-[#E7C990]" : "border-white/15 text-[#A7A198] hover:border-[#B99A68]/50"}`}>
              Last {d} days
            </Link>
          ))}
        </nav>
        <section className="grid gap-4 md:grid-cols-2">
          {REPORTS.map((r) => (
            <article key={r.type} className={`${panel} transition duration-300 hover:-translate-y-1 hover:border-[#D9BD8D]/70 hover:bg-[#171512]`}>
              <h2 className="font-display text-xl">{r.title}</h2>
              <p className="mt-2 text-sm text-[#A7A198]">{r.text}</p>
              <a href={`/api/seller/reports?type=${r.type}&range=${days}`} className="mt-4 inline-block border border-[#B99A68]/40 px-4 py-2 text-xs text-[#E7C990] transition hover:bg-[#B99A68]/15">
                Download CSV{r.type === "products" ? " (current stock)" : ""}
              </a>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
