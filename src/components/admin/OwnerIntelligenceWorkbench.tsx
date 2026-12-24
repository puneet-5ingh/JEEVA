"use client";

import { useMemo, useState } from "react";

type Forecast = { product: string; category: string; units30d: number; dailyAverage: number; next30dEstimate: number };
type CategoryDemand = { category: string; units: number };
type Report = { date: string; orders: number; capturedRevenue: number; refundsPending: number; returnsPending: number; lowStock: number; lateShipments: number; failedNotifications: number };

const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number.isFinite(value) ? value : 0);
const field = "mt-1 w-full border border-black/15 bg-[#EFEFEF] px-3 py-2.5 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";

export default function OwnerIntelligenceWorkbench({ forecast, categories, report }: { forecast: Forecast[]; categories: CategoryDemand[]; report: Report }) {
  const [sellingPrice, setSellingPrice] = useState("1999");
  const [supplierCost, setSupplierCost] = useState("900");
  const [shipping, setShipping] = useState("100");
  const [commission, setCommission] = useState("10");
  const [commissionType, setCommissionType] = useState<"PERCENTAGE" | "FIXED">("PERCENTAGE");
  const [units, setUnits] = useState("1");
  const simulation = useMemo(() => {
    const price = Math.max(0, Number(sellingPrice) || 0);
    const cost = Math.max(0, Number(supplierCost) || 0);
    const freight = Math.max(0, Number(shipping) || 0);
    const fee = Math.max(0, Number(commission) || 0);
    const qty = Math.max(1, Math.floor(Number(units) || 1));
    const commissionPerUnit = commissionType === "PERCENTAGE" ? price * Math.min(100, fee) / 100 : fee;
    const contribution = price - cost - freight - commissionPerUnit;
    return { contribution, total: contribution * qty, commissionPerUnit, margin: price > 0 ? contribution / price * 100 : 0 };
  }, [sellingPrice, supplierCost, shipping, commission, commissionType, units]);

  const copyReport = async () => {
    const lines = [
      `JEEVA DAILY OWNER REPORT — ${report.date}`,
      `Orders placed: ${report.orders}`,
      `Captured online revenue: ${inr(report.capturedRevenue)}`,
      `Pending refunds: ${report.refundsPending}`,
      `Pending return requests: ${report.returnsPending}`,
      `Low-stock variants: ${report.lowStock}`,
      `Late shipments: ${report.lateShipments}`,
      `Failed owner notifications: ${report.failedNotifications}`,
    ].join("\n");
    try { await navigator.clipboard.writeText(lines); window.alert("Daily report copied."); } catch { window.alert("Clipboard access is unavailable. Use Print / Save PDF."); }
  };

  return <div className="space-y-7">
    <section className="grid gap-5 xl:grid-cols-2">
      <div className="border border-[#0A0A0A]/25 bg-[#FFFFFF] p-5">
        <p className="text-[9px] uppercase tracking-[0.22em] text-[#0A0A0A]">What-if financial planning</p>
        <h2 className="mt-1 font-display text-2xl">Profit simulator</h2>
        <p className="mt-2 text-xs leading-5 text-[#5C5C5C]">Change supplier cost, shipping and commission to model per-unit contribution. This is a scenario, not booked profit or supplier payable.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Customer selling price (₹)<input className={field} type="number" min="0" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Supplier actual cost (₹)<input className={field} type="number" min="0" value={supplierCost} onChange={(e) => setSupplierCost(e.target.value)} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Shipping cost (₹)<input className={field} type="number" min="0" value={shipping} onChange={(e) => setShipping(e.target.value)} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Commission value<input className={field} type="number" min="0" value={commission} onChange={(e) => setCommission(e.target.value)} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Commission type<select className={field} value={commissionType} onChange={(e) => setCommissionType(e.target.value as "PERCENTAGE" | "FIXED")}><option value="PERCENTAGE">Percentage of selling price</option><option value="FIXED">Fixed ₹ per unit</option></select></label>
          <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Units in scenario<input className={field} type="number" min="1" max="100000" value={units} onChange={(e) => setUnits(e.target.value)} /></label>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="border border-black/10 p-3"><p className="text-[9px] uppercase text-[#8A8A8A]">Contribution / unit</p><p className={`mt-1 text-xl font-semibold ${simulation.contribution >= 0 ? "text-[#0A0A0A]" : "text-rose-800"}`}>{inr(simulation.contribution)}</p></div>
          <div className="border border-black/10 p-3"><p className="text-[9px] uppercase text-[#8A8A8A]">Scenario total</p><p className={`mt-1 text-xl font-semibold ${simulation.total >= 0 ? "text-[#0A0A0A]" : "text-rose-800"}`}>{inr(simulation.total)}</p></div>
        </div>
        <p className="mt-3 text-[10px] text-[#8A8A8A]">Model margin: {simulation.margin.toFixed(1)}%. Excludes tax, payment gateway fees, discounts, returns, packaging, overhead and other costs not entered.</p>
      </div>
      <div className="border border-[#0A0A0A]/25 bg-[#FFFFFF] p-5">
        <p className="text-[9px] uppercase tracking-[0.22em] text-[#0A0A0A]">Historical demand model</p>
        <h2 className="mt-1 font-display text-2xl">30-day sales forecast</h2>
        <p className="mt-2 text-xs leading-5 text-[#5C5C5C]">Simple baseline using recorded paid order-item quantities over the last 30 days. It is not an AI prediction and does not account for seasonality, promotions or stock-outs.</p>
        <div className="mt-4 space-y-3">
          {forecast.length ? forecast.map((item, index) => <div key={item.product} className="border-b border-black/10 pb-3">
            <div className="flex items-start justify-between gap-3"><div className="flex min-w-0 items-start gap-3"><span className="shrink-0 pt-0.5 tabular-nums text-xs text-[#8A8A8A]">{index + 1}</span><div className="min-w-0"><p className="truncate text-sm text-[#0A0A0A]">{item.product}</p><p className="text-[10px] text-[#8A8A8A]">{item.category} · {item.units30d} units in last 30 days</p></div></div><p className="shrink-0 text-right text-sm text-[#0A0A0A]">~{item.next30dEstimate} units</p></div>
            <div className="mt-2 h-1 overflow-hidden bg-black/10"><div className="h-full bg-[#0A0A0A]" style={{ width: `${Math.min(100, item.next30dEstimate / Math.max(1, ...forecast.map((row) => row.next30dEstimate)) * 100)}%` }} /></div>
          </div>) : <p className="text-xs text-[#8A8A8A]">Not enough recorded paid sales to calculate a baseline.</p>}
        </div>
      </div>
    </section>

    <section className="grid gap-5 xl:grid-cols-2">
      <div className="border border-[#0A0A0A]/25 bg-[#FFFFFF] p-5">
        <p className="text-[9px] uppercase tracking-[0.22em] text-[#0A0A0A]">Category opportunity finder</p>
        <h2 className="mt-1 font-display text-2xl">Recorded category demand</h2>
        <p className="mt-2 text-xs text-[#5C5C5C]">Categories ranked by paid units in the last 30 days. High sales volume is a demand signal, not proof of unmet demand or margin.</p>
        <div className="mt-4 space-y-3">{categories.length ? categories.map((item, index) => <div key={item.category} className="flex items-center justify-between border-b border-black/10 pb-2"><span className="flex min-w-0 items-center gap-3"><span className="tabular-nums text-xs text-[#8A8A8A]">{index + 1}</span><span className="text-sm text-[#333333]">{item.category}</span></span><span className="text-sm tabular-nums text-[#0A0A0A]">{item.units} units</span></div>) : <p className="text-xs text-[#8A8A8A]">No paid category sales recorded in this period.</p>}</div>
      </div>
      <div className="border border-[#0A0A0A]/25 bg-[#FFFFFF] p-5 print:border-black print:bg-white print:text-white">
        <p className="text-[9px] uppercase tracking-[0.22em] text-[#0A0A0A] print:text-white">Daily owner report · India time</p>
        <h2 className="mt-1 font-display text-2xl">Yesterday&apos;s operations</h2>
        <p className="mt-2 text-xs text-[#5C5C5C] print:text-white">Generated from recorded database events. Online revenue includes CAPTURED payments only.</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[
            ["Orders placed", String(report.orders)], ["Captured online revenue", inr(report.capturedRevenue)],
            ["Pending refunds", String(report.refundsPending)], ["Return requests", String(report.returnsPending)],
            ["Low-stock variants", String(report.lowStock)], ["Late shipments", String(report.lateShipments)],
            ["Failed notifications", String(report.failedNotifications)],
          ].map(([name, value]) => <div key={name} className="border border-black/10 p-3 print:border-black"><p className="text-[9px] uppercase text-[#8A8A8A] print:text-white">{name}</p><p className="mt-1 text-lg text-[#0A0A0A] print:text-white">{value}</p></div>)}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 print:hidden"><button onClick={copyReport} className="border border-[#0A0A0A]/50 px-3 py-2 text-[10px] uppercase tracking-wider text-[#0A0A0A]">Copy report</button><button onClick={() => window.print()} className="border border-black/15 px-3 py-2 text-[10px] uppercase tracking-wider text-[#333333]">Print / Save PDF</button></div>
        <p className="mt-3 text-[10px] text-[#8A8A8A] print:text-white">This page is an on-demand report. Automated scheduled email/WhatsApp delivery requires a configured scheduler and delivery integration.</p>
      </div>
    </section>
  </div>;
}
