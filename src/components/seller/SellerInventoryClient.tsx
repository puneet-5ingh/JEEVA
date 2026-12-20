"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type VariantRow = {
  id: string; sku: string; size: string | null; colorName: string | null; productId: string; productTitle: string;
  productStatus: string; isActive: boolean; listedStock: number; onHand: number; reserved: number; damaged: number; lowStockThreshold: number;
};
type LedgerRow = { createdAt: string; sku: string; type: string; delta: number; previousOnHand: number; newOnHand: number; reason: string | null };

const panel = "border border-[#B99A68]/20 bg-[#111110] p-5";
const input = "w-full border border-white/15 bg-[#0B0B0A] px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const button = "border border-[#B99A68]/50 px-3 py-1.5 text-xs text-[#E8D8BD] hover:bg-[#B99A68]/10 disabled:opacity-40";
const STATUS: Record<string, string> = { ACTIVE: "Live", PENDING_APPROVAL: "Waiting approval", DRAFT: "Needs changes", ARCHIVED: "Archived" };
const dateTime = (value: string) => new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export default function SellerInventoryClient() {
  const [variants, setVariants] = useState<VariantRow[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [focus, setFocus] = useState<"ALL" | "IN_STOCK" | "LOW" | "OUT" | "RESERVED">("ALL");
  const [drafts, setDrafts] = useState<Record<string, { delta: string; reason: string }>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const response = await fetch("/api/seller/inventory", { cache: "no-store" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setLoadError(result.error || "Could not load inventory."); return; }
      setVariants(result.variants);
      setLedger(result.ledger);
    } catch {
      setLoadError("Could not reach the server. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return variants.filter((v) => {
      if (lowOnly && v.onHand > v.lowStockThreshold) return false;
      if (focus === "IN_STOCK" && v.onHand <= 0) return false;
      if (focus === "LOW" && v.onHand > v.lowStockThreshold) return false;
      if (focus === "OUT" && v.onHand !== 0) return false;
      if (focus === "RESERVED" && v.reserved <= 0) return false;
      if (!q) return true;
      return v.productTitle.toLowerCase().includes(q) || v.sku.toLowerCase().includes(q);
    });
  }, [variants, query, lowOnly, focus]);

  const totals = useMemo(() => ({
    skus: variants.length,
    onHand: variants.reduce((sum, v) => sum + v.onHand, 0),
    reserved: variants.reduce((sum, v) => sum + v.reserved, 0),
    low: variants.filter((v) => v.onHand <= v.lowStockThreshold).length,
    out: variants.filter((v) => v.onHand === 0).length,
  }), [variants]);

  async function apply(variant: VariantRow) {
    const draft = drafts[variant.id] ?? { delta: "", reason: "" };
    const delta = Number(draft.delta);
    if (!Number.isInteger(delta) || delta === 0) { setMessage({ tone: "error", text: "Enter a whole number other than zero (use minus to reduce)." }); return; }
    setBusyId(variant.id);
    setMessage(null);
    const response = await fetch("/api/seller/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variantId: variant.id, delta, reason: draft.reason }),
    });
    const result = await response.json().catch(() => ({}));
    setBusyId(null);
    if (!response.ok) { setMessage({ tone: "error", text: result.error || "Stock could not be updated." }); return; }
    setMessage({ tone: "ok", text: `${variant.sku}: stock updated.` });
    setDrafts((current) => ({ ...current, [variant.id]: { delta: "", reason: "" } }));
    await load();
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Seller portal</p>
        <h1 className="mt-2 font-display text-4xl text-[#F5F0E7]">Inventory</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#A7A198]">Stock for your own products. Every change is saved in the stock ledger. Reserved units from open orders cannot be taken away.</p>
      </div>
      <span className="mt-8 inline-flex shrink-0 items-center gap-2 self-start border border-emerald-400/50 bg-emerald-400/10 px-4 py-2 text-[10px] uppercase tracking-[0.22em] text-emerald-300">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            Approved seller
          </span>
      </div>

      {loading && <p className="text-sm text-[#A7A198]">Loading inventory…</p>}
      {loadError && <p className="border border-rose-400/30 px-4 py-3 text-sm text-rose-200">{loadError}</p>}
      {message && <p className={`border px-4 py-3 text-sm ${message.tone === "ok" ? "border-emerald-400/30 text-emerald-200" : "border-rose-400/30 text-rose-200"}`}>{message.text}</p>}

      {!loading && !loadError && (
        <>
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {([
              ["SKUs", totals.skus, "ALL"],
              ["On hand units", totals.onHand, "IN_STOCK"],
              ["Reserved units", totals.reserved, "RESERVED"],
              ["Low stock", totals.low, "LOW"],
              ["Out of stock", totals.out, "OUT"],
            ] as const).map(([label, value, key]) => {
              const active = focus === key;
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={active}
                  title={`Show ${label.toLowerCase()} rows`}
                  onClick={() => setFocus(active ? "ALL" : key)}
                  className={`${panel} group text-left transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_-20px_rgba(231,201,144,0.55)] hover:border-[#D9BD8D]/70 hover:bg-[#171512] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B99A68] ${active ? "border-[#E7C990] bg-[#1B1812]" : ""}`}
                >
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">{label}</p>
                  <p className="mt-2 font-display text-2xl text-[#F5F0E7]">{value}</p>
                  <p className="mt-2 text-[9px] uppercase tracking-wider text-[#8F887E] group-hover:text-[#D9BD8D]">{active && key === "ALL" ? "Showing all rows" : active ? "Showing only these · click to clear" : key === "ALL" ? "Show all" : "Click to filter"}</p>
                </button>
              );
            })}
          </section>

          <section className={panel}>
            <div className="mb-4 flex flex-wrap items-end gap-3">
              <label className="min-w-[240px] flex-1 text-[10px] uppercase tracking-wider text-[#8F887E]">
                Search
                <input className={`${input} mt-1`} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Product or SKU" />
              </label>
              <label className="flex items-center gap-2 text-xs text-[#A7A198]">
                <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
                Low stock only
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] text-left text-xs">
                <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]">
                  <tr><th className="pb-2 pr-6">Product</th><th className="pb-2 pr-6">SKU</th><th className="pb-2 pr-6">Variant</th><th className="pb-2 pr-6 text-right">On hand</th><th className="pb-2 pr-6 text-right">Reserved</th><th className="pb-2 pr-6 text-right">Alert at</th><th className="pb-2 pr-6">Status</th><th className="pb-2 pr-6">Change stock</th></tr>
                </thead>
                <tbody>
                  {visible.map((v) => {
                    const draft = drafts[v.id] ?? { delta: "", reason: "" };
                    const low = v.onHand <= v.lowStockThreshold;
                    return (
                      <tr key={v.id} className="border-t border-white/10 align-top">
                        <td className="py-2 pr-6 text-[#E7DCCB]">{v.productTitle}<span className="block text-[10px] text-[#777168]">{STATUS[v.productStatus] ?? v.productStatus}{v.isActive ? "" : " · variant off"}</span></td>
                        <td className="py-2 pr-6 text-[#A7A198]">{v.sku}</td>
                        <td className="py-2 pr-6 text-[#A7A198]">{[v.size, v.colorName].filter(Boolean).join(" · ") || "—"}</td>
                        <td className={`py-2 pr-6 text-right tabular-nums ${low ? "text-amber-300" : "text-[#F5F0E7]"}`}>{v.onHand}</td>
                        <td className="py-2 pr-6 text-right tabular-nums">{v.reserved}</td>
                        <td className="py-2 pr-6 text-right tabular-nums text-[#A7A198]">{v.lowStockThreshold}</td>
                        <td className={`py-2 pr-6 ${v.onHand === 0 ? "text-rose-300" : low ? "text-amber-300" : "text-emerald-300"}`}>{v.onHand === 0 ? "Out of stock" : low ? "Low" : "In stock"}</td>
                        <td className="py-2 pr-6">
                          <div className="flex min-w-[260px] flex-col gap-1.5">
                            <div className="flex gap-2">
                              <input type="number" step={1} className={`${input} w-24`} placeholder="+10 / -5" aria-label={`Quantity change for ${v.sku}`} value={draft.delta} onChange={(e) => setDrafts({ ...drafts, [v.id]: { ...draft, delta: e.target.value } })} />
                              <button type="button" disabled={busyId === v.id} className={button} onClick={() => void apply(v)}>{busyId === v.id ? "Saving…" : "Apply"}</button>
                            </div>
                            <input className={input} placeholder="Reason (required)" aria-label={`Reason for ${v.sku}`} value={draft.reason} onChange={(e) => setDrafts({ ...drafts, [v.id]: { ...draft, reason: e.target.value } })} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!visible.length && <p className="py-6 text-center text-sm text-[#777168]">No stock rows match these filters.</p>}
            </div>
          </section>

          <section className={panel}>
            <p className="mb-4 text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Stock ledger · latest 100</p>
            {ledger.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]"><tr><th className="pb-2 pr-6">When</th><th className="pb-2 pr-6">SKU</th><th className="pb-2 pr-6">Type</th><th className="pb-2 pr-6 text-right">Change</th><th className="pb-2 pr-6 text-right">Before → after</th><th className="pb-2 pr-6">Reason</th></tr></thead>
                  <tbody>
                    {ledger.map((row, index) => (
                      <tr key={`${row.createdAt}-${index}`} className="border-t border-white/10">
                        <td className="py-2 pr-6 text-[#A7A198]">{dateTime(row.createdAt)}</td>
                        <td className="py-2 pr-6 text-[#A7A198]">{row.sku}</td>
                        <td className="py-2 pr-6 text-[#A7A198]">{row.type.replace(/_/g, " ").toLowerCase()}</td>
                        <td className={`py-2 pr-6 text-right tabular-nums ${row.delta < 0 ? "text-rose-300" : "text-emerald-300"}`}>{row.delta > 0 ? `+${row.delta}` : row.delta}</td>
                        <td className="py-2 pr-6 text-right tabular-nums">{row.previousOnHand} → {row.newOnHand}</td>
                        <td className="py-2 pr-6 text-[#E7DCCB]">{row.reason || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-sm text-[#777168]">No stock movements yet.</p>}
          </section>
        </>
      )}
    </div>
  );
}
