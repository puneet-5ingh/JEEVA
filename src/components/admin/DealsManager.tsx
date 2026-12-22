"use client";

import { useCallback, useEffect, useState } from "react";
import ProductPicker, { type PickedProduct } from "@/components/admin/ProductPicker";
import { useAdminLive } from "@/lib/admin-live";

type Deal = { id: string; name: string; discountPercent: number; startsAt: string; endsAt: string; isActive: boolean; status: "LIVE" | "SCHEDULED" | "ENDED" | "PAUSED"; products: PickedProduct[] };
type Draft = { id?: string; name: string; discountPercent: string; startsAt: string; endsAt: string; isActive: boolean; products: PickedProduct[] };

const input = "mt-2 w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68] [color-scheme:dark]";
const primary = "bg-[#D9BD8D] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#090909] transition hover:bg-[#E8D8BD] disabled:opacity-40";
const ghost = "border border-[#B99A68]/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-[#E8D8BD] hover:bg-[#B99A68]/10 disabled:opacity-40";
const tone: Record<Deal["status"], string> = { LIVE: "text-emerald-300", SCHEDULED: "text-sky-300", ENDED: "text-[#777168]", PAUSED: "text-amber-300" };
const when = (v: string) => new Date(v).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
// <input type="datetime-local"> works in the browser's local time; values are sent to the server as exact moments.
const toLocalInput = (iso: string) => { const d = new Date(iso); const off = d.getTimezoneOffset(); return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16); };
const dealPrice = (price: string, pct: number) => Math.round((Number(price) * (100 - pct)) / 100);

function emptyDraft(): Draft {
  const start = new Date(Date.now() + 5 * 60000);
  const end = new Date(start.getTime() + 24 * 3600000);
  return { name: "", discountPercent: "20", startsAt: toLocalInput(start.toISOString()), endsAt: toLocalInput(end.toISOString()), isActive: true, products: [] };
}

export default function DealsManager() {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/deals", { cache: "no-store" });
    const result = await response.json();
    if (response.ok) setDeals(result.deals);
    else setError(result.error || "Could not load deals.");
  }, []);
  useEffect(() => { void load(); }, [load]);
  useAdminLive(load);

  async function call(url: string, method: string, body?: unknown, success = "Saved.") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not save.");
      setNotice(success);
      await load();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!draft) return;
    const body = { name: draft.name, discountPercent: Number(draft.discountPercent), startsAt: new Date(draft.startsAt).toISOString(), endsAt: new Date(draft.endsAt).toISOString(), isActive: draft.isActive, productIds: draft.products.map((p) => p.id) };
    const ok = await call(draft.id ? `/api/admin/deals/${draft.id}` : "/api/admin/deals", draft.id ? "PATCH" : "POST", body, draft.id ? "Deal updated." : "Deal created.");
    if (ok) setDraft(null);
  }

  const pct = Number(draft?.discountPercent) || 0;
  const belowCost = draft ? draft.products.filter((p) => p.sellerCostPrice && dealPrice(p.price, pct) < Number(p.sellerCostPrice)) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[#A7A198]">{deals.filter((d) => d.status === "LIVE").length} live · {deals.filter((d) => d.status === "SCHEDULED").length} scheduled · {deals.length} in total</p>
        {!draft && <button type="button" className={primary} onClick={() => { setDraft(emptyDraft()); setNotice(""); }}>+ New deal</button>}
      </div>
      {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 p-3 text-sm text-red-300">{error}</p>}
      {notice && <p role="status" className="border border-emerald-700/30 bg-emerald-950/20 p-3 text-sm text-emerald-300">{notice}</p>}

      {draft && (
        <section className="space-y-5 border border-[#B99A68]/30 bg-[#111110] p-5">
          <h2 className="font-display text-2xl">{draft.id ? "Edit deal" : "New deal"}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="text-[10px] uppercase tracking-[0.14em] text-[#A7A198] sm:col-span-2">Deal name<input className={input} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Weekend Flash Sale" /></label>
            <label className="text-[10px] uppercase tracking-[0.14em] text-[#A7A198]">Discount %<input className={input} type="number" min={1} max={90} value={draft.discountPercent} onChange={(e) => setDraft({ ...draft, discountPercent: e.target.value })} /></label>
            <label className="flex items-end gap-2 pb-3 text-xs text-[#D6CFC4]"><input type="checkbox" className="accent-[#B99A68]" checked={draft.isActive} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />Active</label>
            <label className="text-[10px] uppercase tracking-[0.14em] text-[#A7A198] sm:col-span-2">Starts<input className={input} type="datetime-local" value={draft.startsAt} onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })} /></label>
            <label className="text-[10px] uppercase tracking-[0.14em] text-[#A7A198] sm:col-span-2">Ends<input className={input} type="datetime-local" value={draft.endsAt} onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })} /></label>
          </div>
          <ProductPicker
            value={draft.products}
            onChange={(products) => setDraft({ ...draft, products })}
            renderExtra={(p) => {
              const price = dealPrice(p.price, pct);
              const low = p.sellerCostPrice && price < Number(p.sellerCostPrice);
              return <span className={low ? "text-amber-300" : "text-[#777168]"}>₹{Number(p.price).toLocaleString("en-IN")} → ₹{price.toLocaleString("en-IN")}{low ? ` · below seller cost ₹${Number(p.sellerCostPrice).toLocaleString("en-IN")}` : ""}</span>;
            }}
          />
          {belowCost.length > 0 && <p className="border border-amber-500/40 bg-amber-950/20 p-3 text-xs text-amber-200">{belowCost.length} product{belowCost.length > 1 ? "s" : ""} would sell below the seller&apos;s cost. Seller payouts follow each seller&apos;s settlement policy, so JEEVA may fund the difference.</p>}
          <p className="text-xs text-[#A7A198]">Deal prices are rounded to whole rupees and apply to the cart, checkout, product pages and listings while the deal runs. Orders already placed keep their price.</p>
          <div className="flex gap-2">
            <button type="button" className={primary} disabled={busy || draft.name.trim().length < 3 || draft.products.length === 0} onClick={save}>{busy ? "Saving…" : "Save deal"}</button>
            <button type="button" className={ghost} onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </section>
      )}

      <section className="overflow-x-auto border border-[#B99A68]/20 bg-[#111110] p-4">
        {deals.length === 0 ? <p className="p-3 text-sm text-[#A7A198]">No deals yet. Create a time-limited deal to show a countdown and a lower price on selected products.</p> : (
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]"><tr className="border-b border-[#B99A68]/20"><th className="py-3 pr-3 font-normal">Sr. No.</th><th className="py-3 pr-3 font-normal">Deal</th><th className="py-3 pr-3 font-normal">Discount</th><th className="py-3 pr-3 font-normal">Window</th><th className="py-3 pr-3 font-normal">Products</th><th className="py-3 pr-3 font-normal">Status</th><th className="py-3 font-normal">Actions</th></tr></thead>
            <tbody>
              {deals.map((d, i) => (
                <tr key={d.id} className="border-b border-white/5 align-top">
                  <td className="py-3 pr-3 tabular-nums text-[#777168]">{i + 1}</td>
                  <td className="py-3 pr-3 text-[#E7DCCB]">{d.name}</td>
                  <td className="py-3 pr-3 tabular-nums">{d.discountPercent}%</td>
                  <td className="py-3 pr-3 text-xs text-[#A7A198]">{when(d.startsAt)}<br />to {when(d.endsAt)}</td>
                  <td className="py-3 pr-3 text-xs text-[#A7A198]">{d.products.length}</td>
                  <td className={`py-3 pr-3 text-xs uppercase tracking-[0.12em] ${tone[d.status]}`}>{d.status.toLowerCase()}</td>
                  <td className="py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {d.status !== "ENDED" && <button type="button" className={ghost} disabled={busy} onClick={() => setDraft({ id: d.id, name: d.name, discountPercent: String(d.discountPercent), startsAt: toLocalInput(d.startsAt), endsAt: toLocalInput(d.endsAt), isActive: d.isActive, products: d.products })}>Edit</button>}
                      {d.status === "LIVE" && <button type="button" className={ghost} disabled={busy} onClick={() => call(`/api/admin/deals/${d.id}`, "PATCH", { action: "pause" }, "Deal paused.")}>Pause</button>}
                      {d.status === "PAUSED" && <button type="button" className={ghost} disabled={busy} onClick={() => call(`/api/admin/deals/${d.id}`, "PATCH", { action: "resume" }, "Deal resumed.")}>Resume</button>}
                      {(d.status === "LIVE" || d.status === "PAUSED") && <button type="button" className={ghost} disabled={busy} onClick={() => { if (window.confirm(`End "${d.name}" now? Prices go back to normal immediately.`)) void call(`/api/admin/deals/${d.id}`, "PATCH", { action: "end" }, "Deal ended."); }}>End now</button>}
                      {d.status === "SCHEDULED" && <button type="button" className="border border-red-500/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-red-300 disabled:opacity-40" disabled={busy} onClick={() => { if (window.confirm(`Delete "${d.name}"? It has not started yet.`)) void call(`/api/admin/deals/${d.id}`, "DELETE", undefined, "Deal deleted."); }}>Delete</button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
