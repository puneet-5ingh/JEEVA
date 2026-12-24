import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { addDays, istDateKey, istDateTime, istDayStart } from "@/lib/ist";

export const metadata = { title: "Finance" };
export const dynamic="force-dynamic";
const money=(v:unknown)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(Number(v??0));
const date=(v:Date)=>istDateTime(v);
const STATUS_TONE: Record<string, string> = {
  CAPTURED: "border-ok/40 text-ok",
  COD_COLLECTED: "border-ok/40 text-ok",
  PROCESSED: "border-ok/40 text-ok",
  PAID: "border-ok/40 text-ok",
  PENDING: "border-warn/40 text-warn",
  COD_PENDING: "border-warn/40 text-warn",
  PROCESSING: "border-warn/40 text-warn",
  APPROVED: "border-ok/40 text-ok",
  FAILED: "border-alert/40 text-alert",
  REFUNDED: "border-warn/40 text-warn",
  PARTIALLY_REFUNDED: "border-warn/40 text-warn",
  DRAFT: "border-[#0A0A0A]/25 text-[#5C5C5C]",
};
const DEFAULT_TONE = "border-[#0A0A0A]/25 text-[#5C5C5C]";
const labelCls = "grid gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]";
const fieldCls = "border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2.5 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A] [color-scheme:dark]";
const cardCls = "border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5";
const thCls = "px-4 py-3 text-left font-semibold";
function StatusBadge({ value }: { value: string }) {
  return <span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider ${STATUS_TONE[value] ?? DEFAULT_TONE}`}>{value.replaceAll("_", " ").toLowerCase()}</span>;
}
function TableFrame({ minWidth, children }: { minWidth: number; children: React.ReactNode }) {
  return <div className="overflow-x-auto border border-[#0A0A0A]/20"><table className="w-full text-left text-sm" style={{ minWidth }}>{children}</table></div>;
}

export default async function AdminFinancePage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; range?: string }> }) {
 if(!await getOwnerSession()) redirect("/admin/login?next=%2Fadmin%2Ffinance");
 const params = await searchParams;
const validDate = (value?: string) => { if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const parts = value.split("-"); if (parts.length !== 3) return false; const year = Number(parts[0]); const month = Number(parts[1]); const day = Number(parts[2]); if (![year, month, day].every(Number.isInteger) || month < 1 || month > 12 || day < 1 || day > 31) return false; const parsed = new Date(Date.UTC(year, month - 1, day)); return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day; };
 const today = new Date();
 const preset = params.range || "30d";
 // Periods are whole India days: from 12:00 am IST on the first day up to (not including) 12:00 am IST after the last.
 const todayKey = istDateKey(today);
 const todayStart = istDayStart(todayKey)!;
 const fromDefault = preset === "7d" ? addDays(todayStart, -6) : preset === "month" ? istDayStart(todayKey.slice(0, 7) + "-01")! : preset === "all" ? new Date("2000-01-01T00:00:00+05:30") : addDays(todayStart, -29);
 const customFrom = validDate(params.from) ? istDayStart(params.from) : undefined;
 const customTo = validDate(params.to) ? istDayStart(params.to) : undefined;
 const from = customFrom ?? fromDefault;
 const toExclusive = customTo ? addDays(customTo, 1) : addDays(todayStart, 1);
 const to = new Date(toExclusive.getTime() - 1); // last moment shown in the period label
 const periodLabel = preset === "custom" || params.from || params.to ? "Custom period" : preset === "7d" ? "Last 7 days" : preset === "month" ? "This month" : preset === "all" ? "All time" : "Last 30 days";
 const onlineWindow = { capturedAt: { gte: from, lt: toExclusive } };
 // COD counts on the day the cash was recorded as collected (capturedAt), not on later record edits.
 const codWindow = { capturedAt: { gte: from, lt: toExclusive } };
 const refundWindow = { processedAt: { gte: from, lt: toExclusive } };
 const [online,cod,processedRefunds,pendingRefunds,payments,sellers,payouts,ledgerTotals]=await Promise.all([
  db.payment.aggregate({where:{status:{in:["CAPTURED","PARTIALLY_REFUNDED","REFUNDED"]},provider:"RAZORPAY",order:{isDemo:false},...onlineWindow},_sum:{amount:true},_count:{_all:true}}),
  db.payment.aggregate({where:{status:"COD_COLLECTED",provider:"COD",order:{isDemo:false},...codWindow},_sum:{amount:true},_count:{_all:true}}),
  db.refund.aggregate({where:{status:"PROCESSED",order:{isDemo:false},...refundWindow},_sum:{amount:true},_count:{_all:true}}),
  db.refund.findMany({where:{status:"PENDING",order:{isDemo:false}},include:{order:{select:{id:true,orderNumber:true,email:true}},returnRequest:{select:{reason:true}}},orderBy:{createdAt:"desc"},take:100}),
  db.payment.findMany({where:{order:{isDemo:false},OR:[{status:"COD_COLLECTED",provider:"COD",...codWindow},{status:{in:["CAPTURED","PARTIALLY_REFUNDED","REFUNDED"]},provider:"RAZORPAY",...onlineWindow},{status:"FAILED",createdAt:{gte:from,lt:toExclusive}}]},include:{order:{select:{id:true,orderNumber:true,email:true,isDemo:true}}},orderBy:{updatedAt:"desc"},take:100}),
  db.seller.findMany({orderBy:{name:"asc"},select:{id:true,name:true,businessName:true,settlementMode:true}}),
  db.sellerPayout.findMany({include:{seller:{select:{name:true,businessName:true}}},orderBy:{createdAt:"desc"},take:100}),
  db.sellerLedgerEntry.groupBy({by:["sellerId"],_sum:{amount:true},_count:{_all:true}}),
 ]);
 const ledgerMap=new Map(ledgerTotals.map(x=>[x.sellerId,{amount:Number(x._sum.amount??0),count:x._count._all}]));
 const pendingPayouts=payouts.filter(p=>p.status!=="PAID");
 const netCollected=Number(online._sum.amount??0)+Number(cod._sum.amount??0)-Number(processedRefunds._sum.amount??0);
 const totals: [string, string, string][] = [
   ["Online gateway collected (Razorpay)", money(online._sum.amount), `${online._count._all} captured or refunded payments`],
   ["COD collected", money(cod._sum.amount), `${cod._count._all} reconciled collections`],
   ["Processed refunds", money(processedRefunds._sum.amount), `${processedRefunds._count._all} confirmed as processed`],
   ["Net recorded collection", money(netCollected), "Captured + COD collected − processed refunds"],
 ];
 const pendingRefundTotal = pendingRefunds.reduce((n, r) => n + Number(r.amount), 0);
 const quickPeriods: [string, string][] = [["7d", "7 days"], ["30d", "30 days"], ["month", "This month"], ["all", "All time"]];
 const customPeriod = Boolean(params.from || params.to);

 return (
  <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
   <AdminPageHeader
     eyebrow="Reconciliation · Operations"
     title="Finance control centre"
     description="Payment collection, refund reconciliation and supplier settlement visibility. These are recorded database totals, not a bank statement or accounting-certified profit report."
     actions={<span className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">{periodLabel}</span>}
   />

   <section aria-label="Report period" className="mb-8 border border-[#0A0A0A]/20 bg-[#FFFFFF] p-4 sm:p-5">
    <div className="flex flex-wrap items-end justify-between gap-4">
     <form method="GET" className="flex flex-wrap items-end gap-3">
      <label className={labelCls}>From<input name="from" type="date" defaultValue={istDateKey(from)} className={fieldCls} /></label>
      <label className={labelCls}>To<input name="to" type="date" defaultValue={istDateKey(to)} className={fieldCls} /></label>
      <button name="range" value="custom" className="bg-[#0A0A0A] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#0A0A0A]">Apply period</button>
     </form>
     <div role="group" aria-label="Quick periods" className="flex flex-wrap gap-1.5">
      {quickPeriods.map(([key, label]) => {
        const active = !customPeriod && preset === key;
        return (
          <Link key={key} href={`/admin/finance?range=${key}`} aria-current={active ? "true" : undefined}
            className={`border px-3 py-2 text-[11px] uppercase tracking-wider transition ${active ? "border-[#0A0A0A] bg-[#0A0A0A]/15 text-[#0A0A0A]" : "border-black/10 text-[#333333] hover:border-[#0A0A0A]/50"}`}>
            {label}
          </Link>
        );
      })}
     </div>
    </div>
    <p className="mt-3 text-[11px] text-[#5C5C5C]">Showing {date(from)} – {date(to)}</p>
   </section>

   <section aria-live="polite" className={`mb-4 flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${pendingRefunds.length ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-ok/40 bg-[#F5F5F5] text-ok"}`}>
    <span>{pendingRefunds.length ? `${pendingRefunds.length} refunds (${money(pendingRefundTotal)}) awaiting reconciliation` : "No refund is waiting for reconciliation"}</span>
    <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · finance</span>
   </section>
   <section className="mb-4 border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
    <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Finance brief · {periodLabel}</p>
    <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">Net recorded collection {money(netCollected)} · {payments.length} payment records · {pendingPayouts.length} unpaid supplier payouts · {pendingRefunds.length} refunds pending.</p>
   </section>

   <section aria-label="Key totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {totals.map(([label, value, hint], index) => (
      <article key={label} className={`${cardCls} relative overflow-hidden ${index === 3 ? "border-ok/40 bg-ok-soft" : ""}`}>
        {/* Money in = green, money going back (refunds) = amber. */}
        <span aria-hidden="true" className={`absolute inset-y-3 left-0 w-[3px] rounded-r-full ${index === 2 ? "bg-warn" : "bg-ok"}`} />
        <p className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">{label}</p>
        <p className={`mt-3 font-display text-3xl tabular-nums ${index === 2 ? "text-warn" : "text-ok"}`}>{value}</p>
        <p className="mt-2 text-[11px] text-[#8A8A8A]">{hint}</p>
      </article>
    ))}
   </section>

   <section aria-label="Items needing attention" className="mt-3 grid gap-3 sm:grid-cols-3">
    <article className="border border-warn/30 bg-[#FFFFFF] p-5">
      <p className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">Refunds awaiting reconciliation</p>
      <p className="mt-3 font-display text-2xl tabular-nums text-warn">{money(pendingRefundTotal)}</p>
      <p className="mt-2 text-[11px] text-[#8A8A8A]">{pendingRefunds.length} pending records</p>
    </article>
    <article className={cardCls}>
      <p className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">Unpaid supplier payouts</p>
      <p className="mt-3 font-display text-2xl tabular-nums">{pendingPayouts.length}</p>
      <p className="mt-2 text-[11px] text-[#8A8A8A]">No payout is automatically marked paid</p>
    </article>
    <article className={cardCls}>
      <p className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">Payment records loaded</p>
      <p className="mt-3 font-display text-2xl tabular-nums">{payments.length}</p>
      <p className="mt-2 text-[11px] text-[#8A8A8A]">Latest 100 non-demo records</p>
    </article>
   </section>

   <section aria-labelledby="settlement-heading" className="mt-10 space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
     <div>
      <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Suppliers</p>
      <h2 id="settlement-heading" className="mt-1.5 font-display text-2xl">Supplier settlement accounts</h2>
      <p className="mt-1 max-w-3xl text-xs text-[#5C5C5C]">Ledger sums are cumulative recorded entries, not a calculated payable until the settlement policy and all costs are reconciled.</p>
     </div>
     <Link href="/admin/sellers" className="border border-[#0A0A0A]/40 px-4 py-2.5 text-[11px] uppercase tracking-wider text-[#0A0A0A] transition hover:border-[#0A0A0A]">Manage suppliers</Link>
    </div>
    <div className="grid gap-3 lg:grid-cols-2">
     {sellers.map((seller) => {
       const total = ledgerMap.get(seller.id);
       return (
        <article key={seller.id} className={cardCls}>
         <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
           <h3 className="truncate text-lg">{seller.businessName || seller.name}</h3>
           <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#5C5C5C]">
            Settlement policy:
            {seller.settlementMode ? <StatusBadge value={seller.settlementMode} /> : <span className="border border-warn/40 px-2 py-0.5 text-[10px] uppercase tracking-wider text-warn">Not configured</span>}
           </p>
          </div>
          <div className="text-right">
           <p className="text-[10px] uppercase tracking-[0.16em] text-[#8A8A8A]">Net recorded ledger</p>
           <p className="mt-1 font-display text-2xl tabular-nums text-[#0A0A0A]">{money(total?.amount ?? 0)}</p>
           <p className="mt-1 text-[11px] text-[#8A8A8A]">{total?.count ?? 0} ledger entries</p>
          </div>
         </div>
        </article>
       );
     })}
     {!sellers.length && <div className="border border-dashed border-[#0A0A0A]/25 p-8 text-center text-sm text-[#5C5C5C] lg:col-span-2">No supplier accounts yet.</div>}
    </div>
   </section>

   <section aria-labelledby="refunds-heading" className="mt-10 space-y-4">
    <div>
     <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Refunds</p>
     <h2 id="refunds-heading" className="mt-1.5 font-display text-2xl">Refunds requiring attention</h2>
    </div>
    <TableFrame minWidth={750}>
     <thead className="bg-[#EFEFEF] text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">
      <tr className="border-b border-[#0A0A0A]/20">{["Sr. No.", "Order", "Customer", "Reason", "Amount", "Created", "Action"].map((heading) => <th key={heading} scope="col" className={thCls}>{heading}</th>)}</tr>
     </thead>
     <tbody className="divide-y divide-[#0A0A0A]/15">
      {pendingRefunds.map((refund, index) => (
        <tr key={refund.id} className="transition hover:bg-[#FFFFFF]"><td className="px-4 py-3 tabular-nums text-[#5C5C5C]">{index + 1}</td>
         <td className="px-4 py-3 font-medium">{refund.order.orderNumber}</td>
         <td className="px-4 py-3 text-xs text-[#5C5C5C]">{refund.order.email}</td>
         <td className="px-4 py-3 text-xs">{refund.reason || refund.returnRequest?.reason || "—"}</td>
         <td className="px-4 py-3 tabular-nums">{money(refund.amount)}</td>
         <td className="px-4 py-3 text-xs text-[#5C5C5C]">{date(refund.createdAt)}</td>
         <td className="px-4 py-3"><Link href={"/admin/orders/" + refund.order.id} className="text-xs text-[#0A0A0A] underline underline-offset-4">Open order</Link></td>
        </tr>
      ))}
      {!pendingRefunds.length && <tr><td colSpan={7} className="px-4 py-10 text-center text-sm text-[#5C5C5C]">No refunds awaiting reconciliation.</td></tr>}
     </tbody>
    </TableFrame>
   </section>

   <section aria-labelledby="payments-heading" className="mt-10 space-y-4">
    <div>
     <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Payments</p>
     <h2 id="payments-heading" className="mt-1.5 font-display text-2xl">Recent payment records</h2>
    </div>
    <TableFrame minWidth={800}>
     <thead className="bg-[#EFEFEF] text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">
      <tr className="border-b border-[#0A0A0A]/20">{["Sr. No.", "Order", "Customer", "Provider", "Status", "Amount", "Last updated", "Review"].map((heading) => <th key={heading} scope="col" className={thCls}>{heading}</th>)}</tr>
     </thead>
     <tbody className="divide-y divide-[#0A0A0A]/15">
      {payments.map((payment, index) => (
        <tr key={payment.id} className="transition hover:bg-[#FFFFFF]"><td className="px-4 py-3 tabular-nums text-[#5C5C5C]">{index + 1}</td>
         <td className="px-4 py-3 font-medium">{payment.order.orderNumber}</td>
         <td className="px-4 py-3 text-xs text-[#5C5C5C]">{payment.order.email}</td>
         <td className="px-4 py-3 text-xs">{payment.provider}</td>
         <td className="px-4 py-3"><StatusBadge value={payment.status} /></td>
         <td className="px-4 py-3 tabular-nums">{money(payment.amount)}</td>
         <td className="px-4 py-3 text-xs text-[#5C5C5C]">{date(payment.updatedAt)}</td>
         <td className="px-4 py-3"><Link href={"/admin/orders/" + payment.order.id} className="text-xs text-[#0A0A0A] underline underline-offset-4">Open order</Link></td>
        </tr>
      ))}
      {!payments.length && <tr><td colSpan={8} className="px-4 py-10 text-center text-sm text-[#5C5C5C]">No payment records in this period.</td></tr>}
     </tbody>
    </TableFrame>
   </section>

   <section aria-labelledby="payouts-heading" className="mt-10 space-y-4">
    <div>
     <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Payouts</p>
     <h2 id="payouts-heading" className="mt-1.5 font-display text-2xl">Supplier payout records</h2>
    </div>
    <TableFrame minWidth={750}>
     <thead className="bg-[#EFEFEF] text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">
      <tr className="border-b border-[#0A0A0A]/20">{["Sr. No.", "Supplier", "Status", "Amount", "Period", "Reference", "Updated"].map((heading) => <th key={heading} scope="col" className={thCls}>{heading}</th>)}</tr>
     </thead>
     <tbody className="divide-y divide-[#0A0A0A]/15">
      {payouts.map((payout, index) => (
        <tr key={payout.id} className="transition hover:bg-[#FFFFFF]"><td className="px-4 py-3 tabular-nums text-[#5C5C5C]">{index + 1}</td>
         <td className="px-4 py-3 font-medium">{payout.seller.businessName || payout.seller.name}</td>
         <td className="px-4 py-3"><StatusBadge value={payout.status} /></td>
         <td className="px-4 py-3 tabular-nums">{money(payout.amount)}</td>
         <td className="px-4 py-3 text-xs text-[#5C5C5C]">{payout.periodStart ? date(payout.periodStart) : "—"} – {payout.periodEnd ? date(payout.periodEnd) : "—"}</td>
         <td className="px-4 py-3 text-xs">{payout.reference || "—"}</td>
         <td className="px-4 py-3 text-xs text-[#5C5C5C]">{date(payout.updatedAt)}</td>
        </tr>
      ))}
      {!payouts.length && <tr><td colSpan={7} className="px-4 py-10 text-center text-sm text-[#5C5C5C]">No supplier payouts recorded.</td></tr>}
     </tbody>
    </TableFrame>
   </section>

   <aside aria-label="Reconciliation notes" className="mt-10 border-l-2 border-[#0A0A0A]/60 bg-[#FFFFFF] p-5 text-xs leading-6 text-[#5C5C5C]">
    <p className="mb-1 text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Reconciliation notes</p>
    COD collection date is the time the cash was recorded as collected. Only CAPTURED online (Razorpay) and COD_COLLECTED COD payments are included in collected totals. Failed, pending and unverified payments are excluded. Do not mark a payout as paid without bank transfer confirmation.
   </aside>
  </main>
 );
}
