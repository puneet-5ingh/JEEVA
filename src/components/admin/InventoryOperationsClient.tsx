"use client";

import { useMemo, useState } from "react";

type Movement = { id: string; delta: number; reason: string; createdAt: string };
type Variant = {
  id: string; productId: string; title: string; productStatus: string; sku: string;
  size: string | null; colorName: string | null; stock: number; threshold: number;
  active: boolean; supplier: string; movements: Movement[];
};

const money = (n: number) => new Intl.NumberFormat("en-IN").format(n);
const date = (v: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(v));

export default function InventoryOperationsClient({ variants: initial }: { variants: Variant[] }) {
  const [variants, setVariants] = useState(initial);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [selectedId, setSelectedId] = useState("");
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [history, setHistory] = useState<Movement[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);

  const filtered = useMemo(() => variants.filter(v => {
    const q = query.trim().toLowerCase();
    const match = !q || [v.title, v.sku, v.supplier, v.colorName || "", v.size || ""].some(x => x.toLowerCase().includes(q));
    const state = v.stock <= 0 ? "OUT" : v.stock <= v.threshold ? "LOW" : "HEALTHY";
    return match && (filter === "ALL" || filter === state);
  }), [variants, query, filter]);
  const selected = variants.find(v => v.id === selectedId);
  const low = variants.filter(v => v.stock > 0 && v.stock <= v.threshold).length;
  const out = variants.filter(v => v.stock <= 0).length;
  const units = variants.reduce((n, v) => n + v.stock, 0);

  async function adjust() {
    const amount = Number(delta);
    if (!selected || !Number.isInteger(amount) || amount === 0 || !note.trim()) {
      setMessage("Select a variant, enter a non-zero whole-number adjustment and add a reason.");
      return;
    }
    if (selected.stock + amount < 0) {
      setMessage("Stock cannot become negative. Reduce the adjustment amount.");
      return;
    }
    if (!window.confirm(`Confirm stock adjustment for ${selected.sku}: ${amount > 0 ? "+" : ""}${amount} units?`)) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin/inventory/adjust", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: selected.id, delta: amount, note: note.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Stock adjustment failed.");
      setVariants(current => current.map(v => v.id === selected.id ? { ...v, stock: data.variant.stock, movements: [{ id: data.movement.id, delta: amount, reason: "ADMIN_ADJUSTMENT", createdAt: new Date().toISOString() }, ...v.movements].slice(0, 5) } : v));
      setDelta(""); setNote(""); setMessage(`Stock updated. ${selected.sku}: ${data.variant.stock} units now available.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Stock adjustment failed."); }
    finally { setBusy(false); }
  }

  async function showHistory(v: Variant) {
    setSelectedId(v.id); setHistoryOpen(true); setMessage("");
    try {
      const response = await fetch("/api/admin/inventory/adjust?variantId=" + encodeURIComponent(v.id), { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not load stock history.");
      setHistory(data.movements || []);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load stock history."); }
  }

  function exportCsv() {
    const rows = [["Product","SKU","Variant","Supplier (internal)","Stock","Low stock threshold","State"], ...filtered.map(v => [v.title,v.sku,[v.size,v.colorName].filter(Boolean).join(" / "),v.supplier,v.stock,v.threshold,v.stock <= 0 ? "OUT" : v.stock <= v.threshold ? "LOW" : "HEALTHY"])];
    const csv = "\uFEFF" + rows.map(row => row.map(value => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a"); a.href = url; a.download = "jeeva-inventory.csv"; a.click(); URL.revokeObjectURL(url);
  }

  return <main className="mx-auto max-w-7xl space-y-6 p-5 text-[#F5F0E7] sm:p-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-xs uppercase tracking-[.2em] text-[#B99A68]">Stock control / Operations</p><h1 className="mt-2 font-display text-4xl">Inventory command centre</h1><p className="mt-2 text-sm text-[#A7A198]">Variant-level stock, risk monitoring, audited adjustments and movement history.</p></div>
      <button onClick={exportCsv} className="border border-[#B99A68]/40 px-4 py-3 text-xs uppercase tracking-wider text-[#E7C990]">Export filtered CSV</button>
    </header>
    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {[["Tracked variants", variants.length, "ALL"],["Sellable units", money(units), "ALL"],["Low stock", low, "LOW"],["Out of stock", out, "OUT"]].map(([label,value,key]) => <button key={String(label)} onClick={() => setFilter(String(key))} className={`border bg-[#111] p-5 text-left transition hover:border-[#B99A68]/70 ${filter===key?"border-[#B99A68]":"border-white/10"}`}><p className="text-xs uppercase tracking-wider text-[#A7A198]">{label}</p><p className="mt-2 text-2xl tabular-nums text-[#E7C990]">{value}</p><p className="mt-2 text-[10px] text-[#777]">Click to filter</p></button>)}
    </section>
    {message && <div role="status" className="border border-[#B99A68]/30 bg-[#171512] px-4 py-3 text-sm text-[#E7D4B3]">{message}</div>}
    <section className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,.8fr)]">
      <div className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row"><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search product, SKU, supplier, size or colour" className="min-w-0 flex-1 border border-white/15 bg-[#111] px-4 py-3 text-sm outline-none focus:border-[#B99A68]"/><select value={filter} onChange={e=>setFilter(e.target.value)} className="border border-white/15 bg-[#111] px-4 py-3 text-sm"><option value="ALL">All stock states</option><option value="LOW">Low stock</option><option value="OUT">Out of stock</option><option value="HEALTHY">Healthy</option></select></div>
        <div className="overflow-x-auto border border-white/10"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-[#171512] text-[10px] uppercase tracking-wider text-[#B99A68]"><tr>{["Product / variant","SKU","Supplier (internal)","Available","Threshold","Stock health","Actions"].map(x=><th key={x} className="px-4 py-3">{x}</th>)}</tr></thead><tbody>{filtered.map(v=><tr key={v.id} className="border-t border-white/10 hover:bg-white/[.025]"><td className="px-4 py-4"><p>{v.title}</p><p className="text-[10px] text-[#888]">{[v.size,v.colorName].filter(Boolean).join(" / ")||"Default"} · {v.productStatus}</p></td><td className="px-4 py-4 text-xs">{v.sku}</td><td className="px-4 py-4 text-xs">{v.supplier}</td><td className="px-4 py-4 tabular-nums">{v.stock}</td><td className="px-4 py-4">{v.threshold}</td><td className="px-4 py-4">{v.stock<=0?<span className="text-red-300">Out of stock</span>:v.stock<=v.threshold?<span className="text-amber-200">Low stock</span>:<span className="text-emerald-200">Healthy</span>}</td><td className="px-4 py-4"><div className="flex gap-3 text-xs"><button onClick={()=>{setSelectedId(v.id);setHistoryOpen(false);}} className="text-[#E7C990] underline">Adjust</button><button onClick={()=>void showHistory(v)} className="text-[#A7C7D8] underline">History</button></div></td></tr>)}{!filtered.length&&<tr><td colSpan={7} className="p-10 text-center text-[#888]">No matching inventory variants.</td></tr>}</tbody></table></div>
        <p className="text-[10px] text-[#777]">Showing {filtered.length} of {variants.length} variants. Supplier and pickup information is private internal data.</p>
      </div>
      <aside className="h-fit border border-[#B99A68]/25 bg-[#111] p-5">
        <p className="text-[10px] uppercase tracking-[.2em] text-[#B99A68]">Controlled stock operation</p><h2 className="mt-2 font-display text-2xl">{historyOpen?"Movement history":"Adjust inventory"}</h2>
        {historyOpen ? <><p className="mt-2 text-sm text-[#A7A198]">{selected?.title} · {selected?.sku}</p><div className="mt-4 space-y-3">{history.map(m=><div key={m.id} className="border-t border-white/10 pt-3 text-xs"><div className="flex justify-between"><span>{m.reason.replaceAll("_"," ")}</span><strong className={m.delta>=0?"text-emerald-300":"text-red-300"}>{m.delta>0?"+":""}{m.delta}</strong></div><p className="mt-1 text-[#777]">{date(m.createdAt)}</p></div>)}{!history.length&&<p className="text-sm text-[#888]">No movement history recorded.</p>}</div><button onClick={()=>setHistoryOpen(false)} className="mt-5 border border-white/15 px-4 py-2 text-xs">Back to adjustment</button></> : <>
          <label className="mt-4 block text-xs text-[#A7A198]">Product variant<select value={selectedId} onChange={e=>setSelectedId(e.target.value)} className="mt-2 w-full border border-white/15 bg-[#090909] px-3 py-3 text-sm"><option value="">Choose variant</option>{variants.map(v=><option key={v.id} value={v.id}>{v.sku} — {v.title} ({v.stock} available)</option>)}</select></label>
          {selected&&<div className="mt-3 border border-white/10 bg-[#090909] p-3 text-xs"><p>{selected.title}</p><p className="mt-1 text-[#888]">SKU {selected.sku} · Current stock: <strong className="text-[#E7C990]">{selected.stock}</strong></p></div>}
          <label className="mt-4 block text-xs text-[#A7A198]">Adjustment quantity (+ add / − remove)<input type="number" step="1" value={delta} onChange={e=>setDelta(e.target.value)} className="mt-2 w-full border border-white/15 bg-[#090909] px-3 py-3 text-sm" placeholder="e.g. 12 or -2"/></label>
          <label className="mt-4 block text-xs text-[#A7A198]">Reason / audit note<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={300} rows={3} className="mt-2 w-full border border-white/15 bg-[#090909] px-3 py-3 text-sm" placeholder="Purchase received, damaged stock, cycle count correction..."/></label>
          <button disabled={busy||!selectedId||!delta||!note.trim()} onClick={()=>void adjust()} className="mt-4 w-full bg-[#C7A46B] px-4 py-3 text-xs font-bold uppercase tracking-wider text-black disabled:opacity-40">{busy?"Saving adjustment...":"Confirm stock adjustment"}</button>
          <p className="mt-3 text-[10px] leading-5 text-[#777]">Every adjustment requires a reason and creates an immutable inventory movement and owner audit record. Stock cannot fall below zero.</p>
        </>}
      </aside>
    </section>
  </main>;
}
