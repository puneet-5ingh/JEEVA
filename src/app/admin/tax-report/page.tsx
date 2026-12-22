import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { addDays, istDateKey, istDayStart } from "@/lib/ist";
import { loadTaxLines, summariseTax } from "@/lib/tax-report";

export const dynamic = "force-dynamic";
export const metadata = { title: "GST report", robots: { index: false, follow: false } };

const inr = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(n);
const field = "border border-[#B99A68]/25 bg-[#090909] px-3 py-2 text-sm text-[#F5F0E7] [color-scheme:dark]";

export default async function TaxReportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; period?: string }> }) {
  if (!(await getOwnerSession())) redirect((await getAdminSession()) ? "/admin/staff-home?denied=1" : "/admin/login?next=%2Fadmin%2Ftax-report");
  const params = await searchParams;
  const todayKey = istDateKey(new Date());
  const monthStart = istDayStart(todayKey.slice(0, 7) + "-01")!;
  const lastMonthStart = istDayStart(istDateKey(addDays(monthStart, -1)).slice(0, 7) + "-01")!;
  let from = monthStart;
  let to = istDayStart(todayKey)!;
  if (params.period === "last-month") { from = lastMonthStart; to = addDays(monthStart, -1); }
  if (params.from || params.to) { from = istDayStart(params.from) ?? from; to = istDayStart(params.to) ?? to; }
  if (to < from) to = from;
  const lines = await loadTaxLines(from, addDays(to, 1));
  const { total, byHsn, bySeller, missingHsn, zeroRate } = summariseTax(lines);
  const tax = total.igst + total.cgst + total.sgst;
  const qs = `from=${istDateKey(from)}&to=${istDateKey(to)}`;

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Finance" title="GST report" description="Taxable value and GST on sold items, by HSN and by seller, for your CA. Prices include GST. This is a working sheet, not a filed return." />

      <section className="flex flex-wrap items-end gap-3 border border-[#B99A68]/20 bg-[#111110] p-4">
        <Link href="/admin/tax-report" className={`border px-4 py-2 text-[10px] uppercase tracking-[0.18em] ${!params.period && !params.from ? "border-[#E7C990] text-[#E7C990]" : "border-[#B99A68]/25 text-[#A7A198]"}`}>This month</Link>
        <Link href="/admin/tax-report?period=last-month" className={`border px-4 py-2 text-[10px] uppercase tracking-[0.18em] ${params.period === "last-month" ? "border-[#E7C990] text-[#E7C990]" : "border-[#B99A68]/25 text-[#A7A198]"}`}>Last month</Link>
        <form action="/admin/tax-report" className="flex flex-wrap items-end gap-2">
          <label className="text-[10px] text-[#A7A198]">From<input type="date" name="from" defaultValue={istDateKey(from)} className={`${field} mt-1 block`} /></label>
          <label className="text-[10px] text-[#A7A198]">To<input type="date" name="to" defaultValue={istDateKey(to)} className={`${field} mt-1 block`} /></label>
          <button className="bg-[#C7A46B] px-4 py-2.5 text-xs font-semibold text-black">Apply</button>
        </form>
        <a href={`/api/admin/tax-report?${qs}`} className="ml-auto border border-[#B99A68]/50 px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-[#E8D8BD] hover:bg-[#B99A68]/10">Download line-level CSV</a>
      </section>
      <p className="text-xs text-[#A7A198]">{istDateKey(from)} to {istDateKey(to)} (India time) · {lines.length} sold lines · cancelled and test orders excluded.</p>

      {(missingHsn > 0 || zeroRate > 0) && (
        <p className="border border-amber-500/40 bg-amber-950/20 p-3 text-sm text-amber-200">
          {missingHsn > 0 && `${missingHsn} line${missingHsn > 1 ? "s" : ""} have no HSN code. `}
          {zeroRate > 0 && `${zeroRate} line${zeroRate > 1 ? "s" : ""} have a 0% GST rate. `}
          Set HSN and GST rate on each product in Products, so the report and invoices are correct.
        </p>
      )}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[
          ["Gross sales (incl. GST)", inr(total.gross)],
          ["Taxable value", inr(total.taxable)],
          ["IGST (inter-state)", inr(total.igst)],
          ["CGST + SGST (same state)", inr(total.cgst + total.sgst)],
          ["Total GST", inr(tax)],
        ].map(([label, value]) => (
          <div key={label} className="border border-[#B99A68]/20 bg-[#111110] p-4"><p className="text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">{label}</p><p className="mt-2 font-display text-2xl">{value}</p></div>
        ))}
      </section>

      <section className="overflow-x-auto border border-[#B99A68]/20 bg-[#111110] p-5">
        <h2 className="font-display text-2xl">HSN summary</h2>
        <table className="mt-4 w-full min-w-[760px] text-left text-sm">
          <thead className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]"><tr className="border-b border-[#B99A68]/20"><th className="py-2 pr-3 font-normal">Sr. No.</th><th className="py-2 pr-3 font-normal">HSN</th><th className="py-2 pr-3 text-right font-normal">Rate</th><th className="py-2 pr-3 text-right font-normal">Qty</th><th className="py-2 pr-3 text-right font-normal">Taxable</th><th className="py-2 pr-3 text-right font-normal">IGST</th><th className="py-2 pr-3 text-right font-normal">CGST</th><th className="py-2 text-right font-normal">SGST</th></tr></thead>
          <tbody>{byHsn.length ? byHsn.map((h, i) => (
            <tr key={`${h.hsn}-${h.ratePercent}`} className="border-b border-white/5"><td className="py-2 pr-3 tabular-nums text-[#777168]">{i + 1}</td><td className={`py-2 pr-3 ${h.hsn === "Missing HSN" ? "text-amber-300" : ""}`}>{h.hsn}</td><td className="py-2 pr-3 text-right tabular-nums">{h.ratePercent}%</td><td className="py-2 pr-3 text-right tabular-nums">{h.quantity}</td><td className="py-2 pr-3 text-right tabular-nums">{inr(h.taxable)}</td><td className="py-2 pr-3 text-right tabular-nums">{inr(h.igst)}</td><td className="py-2 pr-3 text-right tabular-nums">{inr(h.cgst)}</td><td className="py-2 text-right tabular-nums">{inr(h.sgst)}</td></tr>
          )) : <tr><td colSpan={8} className="py-4 text-[#777168]">No sales in this period.</td></tr>}</tbody>
        </table>
      </section>

      <section className="overflow-x-auto border border-[#B99A68]/20 bg-[#111110] p-5">
        <h2 className="font-display text-2xl">Seller summary</h2>
        <p className="mt-1 text-xs text-[#A7A198]">Net taxable value per seller is the base for marketplace TCS under GST. Confirm the current TCS rate and your filing with your CA.</p>
        <table className="mt-4 w-full min-w-[720px] text-left text-sm">
          <thead className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]"><tr className="border-b border-[#B99A68]/20"><th className="py-2 pr-3 font-normal">Sr. No.</th><th className="py-2 pr-3 font-normal">Seller</th><th className="py-2 pr-3 font-normal">GSTIN</th><th className="py-2 pr-3 text-right font-normal">Gross</th><th className="py-2 pr-3 text-right font-normal">Taxable value</th><th className="py-2 text-right font-normal">GST</th></tr></thead>
          <tbody>{bySeller.length ? bySeller.map((s, i) => (
            <tr key={`${s.seller}-${s.gstin}`} className="border-b border-white/5"><td className="py-2 pr-3 tabular-nums text-[#777168]">{i + 1}</td><td className="py-2 pr-3">{s.seller}</td><td className={`py-2 pr-3 text-xs ${s.gstin ? "" : "text-amber-300"}`}>{s.gstin ?? "Not on file"}</td><td className="py-2 pr-3 text-right tabular-nums">{inr(s.gross)}</td><td className="py-2 pr-3 text-right tabular-nums">{inr(s.taxable)}</td><td className="py-2 text-right tabular-nums">{inr(s.igst + s.cgst + s.sgst)}</td></tr>
          )) : <tr><td colSpan={6} className="py-4 text-[#777168]">No sales in this period.</td></tr>}</tbody>
        </table>
      </section>
      <p className="text-[10px] leading-5 text-[#716B62]">GST rate and HSN come from each product as it is set today. Refunds and returns are not deducted here; adjust them with credit notes in your return. Shipping charges are not included.</p>
    </main>
  );
}
