"use client";

import { useMemo, useState } from "react";

const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number.isFinite(value) ? value : 0);
const field = "mt-1 w-full border border-white/15 bg-[#090909] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";

/** What-if per-unit contribution for a seller product. A scenario only, never booked profit or a payable. */
export default function ProfitSimulator() {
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

  return (
      <div className="border border-[#B99A68]/25 bg-[#111110] p-5">
        <p className="text-[9px] uppercase tracking-[0.22em] text-[#B99A68]">What-if financial planning</p>
        <h2 className="mt-1 font-display text-2xl">Profit simulator</h2>
        <p className="mt-2 text-xs leading-5 text-[#A7A198]">Change supplier cost, shipping and commission to model per-unit contribution. This is a scenario, not booked profit or supplier payable.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="text-[10px] uppercase tracking-wider text-[#A7A198]">Customer selling price (₹)<input className={field} type="number" min="0" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#A7A198]">Supplier actual cost (₹)<input className={field} type="number" min="0" value={supplierCost} onChange={(e) => setSupplierCost(e.target.value)} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#A7A198]">Shipping cost (₹)<input className={field} type="number" min="0" value={shipping} onChange={(e) => setShipping(e.target.value)} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#A7A198]">Commission value<input className={field} type="number" min="0" value={commission} onChange={(e) => setCommission(e.target.value)} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#A7A198]">Commission type<select className={field} value={commissionType} onChange={(e) => setCommissionType(e.target.value as "PERCENTAGE" | "FIXED")}><option value="PERCENTAGE">Percentage of selling price</option><option value="FIXED">Fixed ₹ per unit</option></select></label>
          <label className="text-[10px] uppercase tracking-wider text-[#A7A198]">Units in scenario<input className={field} type="number" min="1" max="100000" value={units} onChange={(e) => setUnits(e.target.value)} /></label>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="border border-white/10 p-3"><p className="text-[9px] uppercase text-[#887B67]">Contribution / unit</p><p className={`mt-1 text-xl font-semibold ${simulation.contribution >= 0 ? "text-[#E7C990]" : "text-rose-300"}`}>{inr(simulation.contribution)}</p></div>
          <div className="border border-white/10 p-3"><p className="text-[9px] uppercase text-[#887B67]">Scenario total</p><p className={`mt-1 text-xl font-semibold ${simulation.total >= 0 ? "text-[#E7C990]" : "text-rose-300"}`}>{inr(simulation.total)}</p></div>
        </div>
        <p className="mt-3 text-[10px] text-[#887B67]">Model margin: {simulation.margin.toFixed(1)}%. Excludes tax, payment gateway fees, discounts, returns, packaging, overhead and other costs not entered.</p>
      </div>
  );
}
