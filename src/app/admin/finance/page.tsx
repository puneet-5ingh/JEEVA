import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
export const dynamic="force-dynamic";
const money=(v:unknown)=>new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR",maximumFractionDigits:2}).format(Number(v??0));
const date=(v:Date)=>new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short"}).format(v);
export default async function AdminFinancePage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string; range?: string }> }) {
 if(!await getOwnerSession()) redirect("/admin/login?next=%2Fadmin%2Ffinance");
 const params = await searchParams;
const validDate = (value?: string) => { if (!value || !/^\\d{4}-\\d{2}-\\d{2}$/.test(value)) return false; const [year, month, day] = value.split("-").map(Number); const parsed = new Date(Date.UTC(year, month - 1, day)); return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day; };
 const today = new Date();
 const preset = params.range || "30d";
 const fromDefault = new Date(today);
 if (preset === "7d") fromDefault.setDate(today.getDate() - 6);
 else if (preset === "month") fromDefault.setDate(1);
 else if (preset === "all") fromDefault.setFullYear(2000, 0, 1);
 else fromDefault.setDate(today.getDate() - 29);
 const from = validDate(params.from) ? new Date(params.from + "T00:00:00.000Z") : fromDefault;
 const to = validDate(params.to) ? new Date(params.to + "T23:59:59.999Z") : new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999);
 const periodLabel = preset === "custom" || params.from || params.to ? "Custom period" : preset === "7d" ? "Last 7 days" : preset === "month" ? "This month" : preset === "all" ? "All time" : "Last 30 days";
 const onlineWindow = { capturedAt: { gte: from, lte: to } };
 const codWindow = { updatedAt: { gte: from, lte: to } };
 const refundWindow = { processedAt: { gte: from, lte: to } };
 const [online,cod,processedRefunds,pendingRefunds,payments,sellers,payouts,ledgerTotals]=await Promise.all([
  db.payment.aggregate({where:{status:{in:["CAPTURED","PARTIALLY_REFUNDED","REFUNDED"]},provider:"RAZORPAY",order:{isDemo:false},...onlineWindow},_sum:{amount:true},_count:{_all:true}}),
  db.payment.aggregate({where:{status:"COD_COLLECTED",provider:"COD",order:{isDemo:false},...codWindow},_sum:{amount:true},_count:{_all:true}}),
  db.refund.aggregate({where:{status:"PROCESSED",order:{isDemo:false},...refundWindow},_sum:{amount:true},_count:{_all:true}}),
  db.refund.findMany({where:{status:"PENDING",order:{isDemo:false}},include:{order:{select:{id:true,orderNumber:true,email:true}},returnRequest:{select:{reason:true}}},orderBy:{createdAt:"desc"},take:100}),
  db.payment.findMany({where:{status:{in:["CAPTURED","COD_COLLECTED","PARTIALLY_REFUNDED","REFUNDED","FAILED"]},order:{isDemo:false},updatedAt:{gte:from,lte:to}},include:{order:{select:{id:true,orderNumber:true,email:true,isDemo:true}}},orderBy:{updatedAt:"desc"},take:100}),
  db.seller.findMany({orderBy:{name:"asc"},select:{id:true,name:true,businessName:true,settlementMode:true}}),
  db.sellerPayout.findMany({include:{seller:{select:{name:true,businessName:true}}},orderBy:{createdAt:"desc"},take:100}),
  db.sellerLedgerEntry.groupBy({by:["sellerId"],_sum:{amount:true},_count:{_all:true}}),
 ]);
 const ledgerMap=new Map(ledgerTotals.map(x=>[x.sellerId,{amount:Number(x._sum.amount??0),count:x._count._all}]));
 const pendingPayouts=payouts.filter(p=>p.status!=="PAID");
 const netCollected=Number(online._sum.amount??0)+Number(cod._sum.amount??0)-Number(processedRefunds._sum.amount??0);
 return <main className="mx-auto max-w-7xl space-y-7 p-5 text-[#F5F0E7] sm:p-8">
  <header><p className="text-xs uppercase tracking-[.2em] text-[#B99A68]">Reconciliation / Operations</p><h1 className="mt-2 font-display text-4xl">Finance control centre</h1><p className="mt-2 max-w-3xl text-sm text-[#A7A198]">Payment collection, refund reconciliation and supplier settlement visibility. These are recorded database totals, not a bank statement or accounting-certified profit report.</p>
  <form method="GET" className="mt-5 flex flex-wrap items-end gap-3 border border-white/10 bg-[#111] p-4">
   <label className="grid gap-1 text-[10px] uppercase tracking-wider text-[#A7A198]">From<input name="from" type="date" defaultValue={from.toISOString().slice(0,10)} className="border border-white/15 bg-[#090909] px-3 py-2 text-xs text-white"/></label>
   <label className="grid gap-1 text-[10px] uppercase tracking-wider text-[#A7A198]">To<input name="to" type="date" defaultValue={to.toISOString().slice(0,10)} className="border border-white/15 bg-[#090909] px-3 py-2 text-xs text-white"/></label>
   <button name="range" value="custom" className="border border-[#B99A68]/50 px-4 py-2 text-xs text-[#E7C990]">Apply report period</button>
   <div className="flex flex-wrap gap-2 text-xs"><Link href="/admin/finance?range=7d" className="border border-white/10 px-3 py-2 text-[#C9C1B5]">7 days</Link><Link href="/admin/finance?range=30d" className="border border-white/10 px-3 py-2 text-[#C9C1B5]">30 days</Link><Link href="/admin/finance?range=month" className="border border-white/10 px-3 py-2 text-[#C9C1B5]">This month</Link><Link href="/admin/finance?range=all" className="border border-white/10 px-3 py-2 text-[#C9C1B5]">All time</Link></div>
   <span className="ml-auto text-[10px] text-[#888]">{periodLabel}: {date(from)} – {date(to)}</span>
  </form></header>
  <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[
   ["Razorpay gross collected",money(online._sum.amount),online._count._all+" captured / refunded payment records"],
   ["COD collected",money(cod._sum.amount),cod._count._all+" reconciled collections"],
   ["Processed refunds",money(processedRefunds._sum.amount),processedRefunds._count._all+" confirmed processed"],
   ["Net recorded collection",money(netCollected),"Captured + COD collected − processed refunds"],
  ].map(([k,v,d])=><article key={k} className="border border-white/10 bg-[#111] p-5"><p className="text-xs uppercase tracking-wider text-[#888]">{k}</p><p className="mt-3 text-2xl text-[#E7C990] tabular-nums">{v}</p><p className="mt-2 text-[10px] text-[#777]">{d}</p></article>)}</section>
  <section className="grid gap-3 sm:grid-cols-3"><article className="border border-amber-500/20 bg-[#111] p-4"><p className="text-xs text-[#888]">Refunds awaiting reconciliation</p><p className="mt-2 text-2xl text-amber-200">{money(pendingRefunds.reduce((n,r)=>n+Number(r.amount),0))}</p><p className="text-[10px] text-[#777]">{pendingRefunds.length} pending records</p></article><article className="border border-white/10 bg-[#111] p-4"><p className="text-xs text-[#888]">Unpaid supplier payouts</p><p className="mt-2 text-2xl">{pendingPayouts.length}</p><p className="text-[10px] text-[#777]">No payout is automatically marked paid</p></article><article className="border border-white/10 bg-[#111] p-4"><p className="text-xs text-[#888]">Payment records loaded</p><p className="mt-2 text-2xl">{payments.length}</p><p className="text-[10px] text-[#777]">Latest 100 non-demo records</p></article></section>
  <section className="space-y-3"><div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="font-display text-2xl">Supplier settlement accounts</h2><p className="mt-1 text-xs text-[#777]">Ledger sums are cumulative recorded entries; not a calculated payable until settlement policy and all costs are reconciled.</p></div><Link href="/admin/sellers" className="border border-[#B99A68]/40 px-4 py-2 text-xs text-[#E7C990]">Manage suppliers</Link></div>
   <div className="grid gap-3 lg:grid-cols-2">{sellers.map(s=>{const total=ledgerMap.get(s.id);return <article key={s.id} className="border border-[#B99A68]/20 bg-[#111] p-5"><div className="flex flex-wrap justify-between gap-3"><div><h3 className="text-lg">{s.businessName||s.name}</h3><p className="mt-1 text-xs text-[#888]">Settlement policy: {s.settlementMode??"NOT CONFIGURED"}</p></div><div className="text-right"><p className="text-[10px] text-[#777]">Net recorded ledger sum</p><p className="text-xl text-[#E7C990]">{money(total?.amount??0)}</p><p className="text-[10px] text-[#777]">{total?.count??0} ledger entries</p></div></div></article>})}{!sellers.length&&<p className="text-sm text-[#888]">No supplier accounts.</p>}</div>
  </section>
  <section className="space-y-3"><h2 className="font-display text-2xl">Refunds requiring attention</h2><div className="overflow-x-auto border border-white/10"><table className="w-full min-w-[750px] text-left text-sm"><thead className="bg-[#171512] text-[10px] uppercase text-[#B99A68]"><tr>{["Order","Customer","Reason","Amount","Created","Action"].map(x=><th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody>{pendingRefunds.map(r=><tr key={r.id} className="border-t border-white/10"><td className="px-4 py-3">{r.order.orderNumber}</td><td className="px-4 py-3 text-xs">{r.order.email}</td><td className="px-4 py-3 text-xs">{r.reason||r.returnRequest?.reason||"—"}</td><td className="px-4 py-3 tabular-nums">{money(r.amount)}</td><td className="px-4 py-3 text-xs">{date(r.createdAt)}</td><td className="px-4 py-3"><Link href={"/admin/orders/"+r.order.id} className="text-xs text-[#E7C990] underline">Review refund</Link></td></tr>)}{!pendingRefunds.length&&<tr><td colSpan={6} className="p-8 text-center text-[#888]">No pending refunds.</td></tr>}</tbody></table></div></section>
  <section className="space-y-3"><h2 className="font-display text-2xl">Recent payment records</h2><div className="overflow-x-auto border border-white/10"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-[#171512] text-[10px] uppercase text-[#B99A68]"><tr>{["Order","Customer","Provider","Status","Amount","Last updated","Review"].map(x=><th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody>{payments.map(p=><tr key={p.id} className="border-t border-white/10"><td className="px-4 py-3">{p.order.orderNumber}</td><td className="px-4 py-3 text-xs">{p.order.email}</td><td className="px-4 py-3 text-xs">{p.provider}</td><td className="px-4 py-3 text-xs">{p.status}</td><td className="px-4 py-3 tabular-nums">{money(p.amount)}</td><td className="px-4 py-3 text-xs">{date(p.updatedAt)}</td><td className="px-4 py-3"><Link href={"/admin/orders/"+p.order.id} className="text-xs text-[#E7C990] underline">Open order</Link></td></tr>)}{!payments.length&&<tr><td colSpan={7} className="p-8 text-center text-[#888]">No payment records.</td></tr>}</tbody></table></div></section>
  <section className="space-y-3"><h2 className="font-display text-2xl">Supplier payout records</h2><div className="overflow-x-auto border border-white/10"><table className="w-full min-w-[750px] text-left text-sm"><thead className="bg-[#171512] text-[10px] uppercase text-[#B99A68]"><tr>{["Supplier","Status","Amount","Period","Reference","Updated"].map(x=><th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody>{payouts.map(p=><tr key={p.id} className="border-t border-white/10"><td className="px-4 py-3">{p.seller.businessName||p.seller.name}</td><td className="px-4 py-3">{p.status}</td><td className="px-4 py-3 tabular-nums">{money(p.amount)}</td><td className="px-4 py-3 text-xs">{p.periodStart?date(p.periodStart):"—"} – {p.periodEnd?date(p.periodEnd):"—"}</td><td className="px-4 py-3 text-xs">{p.reference||"—"}</td><td className="px-4 py-3 text-xs">{date(p.updatedAt)}</td></tr>)}{!payouts.length&&<tr><td colSpan={6} className="p-8 text-center text-[#888]">No payout records.</td></tr>}</tbody></table></div></section>
  <p className="text-[10px] text-[#777]">COD collection date is based on the payment record update. Only CAPTURED Razorpay and COD_COLLECTED COD payments are included in collected totals. Failed, pending and unverified payments are excluded. Do not mark a payout as paid without bank transfer confirmation.</p>
 </main>;
}