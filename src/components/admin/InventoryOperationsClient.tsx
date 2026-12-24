"use client";

import { useEffect, useMemo, useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

type Movement = { id: string; delta: number; reason: string; createdAt: string };
type Variant = {
  id: string; productId: string; title: string; productStatus: string; sku: string;
  size: string | null; colorName: string | null; stock: number; threshold: number;
  active: boolean; supplier: string; movements: Movement[];
};

const units = (n: number) => new Intl.NumberFormat("en-IN").format(n);
const date = (v: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(v));
const stockState = (v: Pick<Variant, "stock" | "threshold">) => (v.stock <= 0 ? "OUT" : v.stock <= v.threshold ? "LOW" : "HEALTHY");
const field = "mt-1.5 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2.5 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const labelCls = "block text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]";
const rowButton = "whitespace-nowrap border border-[#0A0A0A]/35 px-2.5 py-1.5 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] transition hover:border-[#0A0A0A] hover:bg-[#0A0A0A]/10";

export default function InventoryOperationsClient({ variants: initial }: { variants: Variant[] }) {
  const [items, setItems] = useState(initial);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");

  const [drawerId, setDrawerId] = useState<string | null>(null);
  const [mode, setMode] = useState<"adjust" | "history">("adjust");
  const [movements, setMovements] = useState<Movement[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [delta, setDelta] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [drawerMessage, setDrawerMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [pageMessage, setPageMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const filtered = useMemo(
    () =>
      items.filter((v) => {
        const q = query.trim().toLowerCase();
        const match = !q || [v.title, v.sku, v.supplier, v.colorName || "", v.size || ""].some((x) => x.toLowerCase().includes(q));
        return match && (filter === "ALL" || filter === stockState(v));
      }),
    [items, query, filter],
  );
  const low = items.filter((v) => v.stock > 0 && v.stock <= v.threshold).length;
  const out = items.filter((v) => v.stock <= 0).length;
  const totalUnits = items.reduce((n, v) => n + v.stock, 0);
  const healthy = items.length - low - out;
  const current = items.find((v) => v.id === drawerId) ?? null;
  const amount = Number(delta);
  const amountValid = delta !== "" && Number.isInteger(amount) && amount !== 0;
  const projected = current && amountValid ? current.stock + amount : null;
  const adjustProblem = !current
    ? ""
    : !delta
      ? ""
      : !Number.isInteger(amount) || amount === 0
        ? "Enter a non-zero whole number (use + to add, − to remove)."
        : projected !== null && projected < 0
          ? "Stock cannot become negative. Reduce the amount."
          : !note.trim() && amountValid
            ? "A reason is required for every adjustment."
            : "";

  useEffect(() => {
    if (!drawerId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawerId(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerId]);

  async function openDrawer(v: Variant, nextMode: "adjust" | "history") {
    setDrawerId(v.id);
    setMode(nextMode);
    setDelta("");
    setNote("");
    setDrawerMessage(null);
    setMovements([]);
    setHistoryLoading(true);
    try {
      const response = await fetch("/api/admin/inventory/adjust?variantId=" + encodeURIComponent(v.id), { cache: "no-store", credentials: "same-origin" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not load stock history.");
      setMovements(data.movements || []);
    } catch (error) {
      setDrawerMessage({ tone: "error", text: error instanceof Error ? error.message : "Could not load stock history." });
    } finally {
      setHistoryLoading(false);
    }
  }

  async function submitAdjustment() {
    if (!current || !amountValid || !note.trim() || adjustProblem) return;
    if (!window.confirm(`Confirm stock change for ${current.sku}: ${amount > 0 ? "+" : ""}${amount} units (new stock ${projected})?`)) return;
    setBusy(true);
    setDrawerMessage(null);
    try {
      const response = await fetch("/api/admin/inventory/adjust", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ variantId: current.id, delta: amount, note: note.trim() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Stock adjustment failed.");
      const newStock: number = data.variant.stock;
      setItems((list) => list.map((v) => (v.id === current.id ? { ...v, stock: newStock } : v)));
      setMovements((list) => [{ id: data.movement.id, delta: amount, reason: "ADMIN_ADJUSTMENT", createdAt: new Date().toISOString() }, ...list]);
      setDelta("");
      setNote("");
      setPageMessage({ tone: "ok", text: `Stock updated. ${current.sku} now has ${newStock} units.` });
      setDrawerMessage({ tone: "ok", text: `Saved. New stock is ${newStock}.` });
    } catch (error) {
      setDrawerMessage({ tone: "error", text: error instanceof Error ? error.message : "Stock adjustment failed." });
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const rows = [
      ["Product", "SKU", "Variant", "Supplier (internal)", "Stock", "Low stock threshold", "State"],
      ...filtered.map((v) => [v.title, v.sku, [v.size, v.colorName].filter(Boolean).join(" / "), v.supplier, v.stock, v.threshold, stockState(v)]),
    ];
    const csv = "\uFEFF" + rows.map((row) => row.map((value) => '"' + String(value ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "jeeva-inventory.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const cards = [
    { key: "ALL", label: "Tracked variants", value: units(items.length), hint: `${healthy} healthy` },
    { key: "UNITS", label: "Sellable units", value: units(totalUnits), hint: "Across active variants" },
    { key: "LOW", label: "Low stock", value: units(low), hint: "At or below threshold" },
    { key: "OUT", label: "Out of stock", value: units(out), hint: "Zero available" },
  ];

  return (
    <main className="mx-auto w-full max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="Stock control · Operations"
        title="Inventory"
        description="Variant-level stock health, audited adjustments and movement history."
        actions={
          <button type="button" onClick={exportCsv} disabled={!filtered.length} className="border border-[#0A0A0A]/40 px-4 py-2.5 text-[11px] uppercase tracking-[0.14em] text-[#0A0A0A] transition hover:border-[#0A0A0A] disabled:opacity-40">
            Export filtered CSV
          </button>
        }
      />

      <section aria-label="Stock summary" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map((c) => {
          const clickable = c.key !== "UNITS";
          const active = clickable && filter === c.key;
          return (
            <button
              key={c.label}
              type="button"
              disabled={!clickable}
              aria-pressed={clickable ? active : undefined}
              onClick={() => setFilter(c.key)}
              className={`min-w-0 border bg-[#FFFFFF] p-4 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] disabled:cursor-default sm:p-5 ${active ? "border-[#0A0A0A]" : "border-[#0A0A0A]/20 hover:border-[#0A0A0A]/50"}`}
            >
              <p className="truncate text-[10px] uppercase tracking-[0.14em] text-[#5C5C5C]">{c.label}</p>
              <p className={`mt-2 font-display text-2xl tabular-nums sm:text-3xl ${c.key === "OUT" && out ? "text-red-800" : c.key === "LOW" && low ? "text-amber-800" : "text-[#0A0A0A]"}`}>{c.value}</p>
              <p className="mt-1.5 truncate text-[11px] text-[#8A8A8A]">{active ? "Showing this view" : c.hint}</p>
            </button>
          );
        })}
      </section>

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${out + low ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}>
        <span>{out + low ? `${units(out)} variants out of stock and ${units(low)} low on stock` : "All tracked variants are healthy"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · stock control</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Stock brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
          {units(items.length)} variants tracked · {units(totalUnits)} sellable units · {units(low)} low · {units(out)} out of stock · {units(healthy)} healthy.
        </p>
      </section>

      {pageMessage && (
        <div role="status" aria-live="polite" className={`mt-4 flex items-center justify-between gap-4 border px-4 py-3 text-sm ${pageMessage.tone === "ok" ? "border-emerald-700/40 bg-emerald-50/20 text-emerald-800" : "border-red-500/30 bg-red-50/20 text-red-800"}`}>
          <span>{pageMessage.text}</span>
          <button type="button" onClick={() => setPageMessage(null)} className="text-xs underline underline-offset-4 opacity-80 hover:opacity-100">Dismiss</button>
        </div>
      )}

      <section aria-label="Inventory list" className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search product, SKU, supplier, size or colour" aria-label="Search inventory" className={`${field} mt-0 min-w-0 flex-1 bg-[#FFFFFF] px-4 py-3`} />
          <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Stock state" className="border border-[#0A0A0A]/25 bg-[#FFFFFF] px-4 py-3 text-sm text-[#0A0A0A] [color-scheme:dark] sm:w-52">
            <option value="ALL">All stock states</option>
            <option value="LOW">Low stock</option>
            <option value="OUT">Out of stock</option>
            <option value="HEALTHY">Healthy</option>
          </select>
        </div>

        <div className="border border-[#0A0A0A]/20">
          <table className="w-full table-fixed text-left text-sm">
            <caption className="sr-only">Inventory variants</caption>
            <colgroup>
              <col className="w-14" />
              <col />
              <col className="w-0 xl:w-36" />
              <col className="w-0 xl:w-40" />
              <col className="w-20" />
              <col className="w-0 xl:w-24" />
              <col className="w-24" />
              <col className="w-52 sm:w-64" />
            </colgroup>
            <thead className="bg-[#EFEFEF] text-[10px] uppercase tracking-[0.14em] text-[#0A0A0A]">
              <tr className="border-b border-[#0A0A0A]/20">
                <th scope="col" className="px-3 py-3 font-semibold sm:px-4">Sr. No.</th>
                <th scope="col" className="px-3 py-3 font-semibold sm:px-4">Product / variant</th>
                <th scope="col" className="hidden px-4 py-3 font-semibold xl:table-cell">SKU</th>
                <th scope="col" className="hidden px-4 py-3 font-semibold xl:table-cell">Supplier (internal)</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold sm:px-4">Available</th>
                <th scope="col" className="hidden px-4 py-3 text-right font-semibold xl:table-cell">Threshold</th>
                <th scope="col" className="px-3 py-3 font-semibold sm:px-4">Health</th>
                <th scope="col" className="px-3 py-3 text-right font-semibold sm:px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0A0A0A]/15">
              {filtered.map((v, index) => {
                const state = stockState(v);
                const open = drawerId === v.id;
                return (
                  <tr key={v.id} className={`align-middle transition hover:bg-[#FFFFFF] ${open ? "bg-[#F5F5F5]" : ""}`}>
                    <td className="px-3 py-3 tabular-nums text-[#5C5C5C] sm:px-4">{index + 1}</td>
                    <td className="px-3 py-3 sm:px-4">
                      <p className="truncate font-medium">{v.title}</p>
                      <p className="mt-0.5 truncate text-[11px] text-[#5C5C5C]">{[v.size, v.colorName].filter(Boolean).join(" / ") || "Default"} · {v.productStatus.toLowerCase()}</p>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-[#8A8A8A] xl:hidden">{v.sku}</p>
                    </td>
                    <td className="hidden truncate px-4 py-3 font-mono text-xs text-[#5C5C5C] xl:table-cell">{v.sku}</td>
                    <td className="hidden truncate px-4 py-3 text-xs text-[#5C5C5C] xl:table-cell">{v.supplier}</td>
                    <td className="px-3 py-3 text-right font-medium tabular-nums sm:px-4">{v.stock}</td>
                    <td className="hidden px-4 py-3 text-right tabular-nums text-[#5C5C5C] xl:table-cell">{v.threshold}</td>
                    <td className="px-3 py-3 sm:px-4">
                      <span className={`inline-block whitespace-nowrap border px-2 py-0.5 text-[10px] uppercase tracking-wider ${state === "OUT" ? "border-red-500/40 text-red-800" : state === "LOW" ? "border-amber-500/40 text-amber-800" : "border-emerald-600/40 text-emerald-800"}`}>
                        {state === "OUT" ? "Out" : state === "LOW" ? "Low" : "Healthy"}
                      </span>
                    </td>
                    <td className="px-3 py-3 sm:px-4">
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => void navigator.clipboard?.writeText(v.sku)} aria-label={`Copy SKU ${v.sku}`} className={rowButton}>Copy SKU</button>
                        <button type="button" onClick={() => void openDrawer(v, "adjust")} aria-label={`Adjust stock for ${v.sku}`} className={rowButton}>Adjust</button>
                        <button type="button" onClick={() => void openDrawer(v, "history")} aria-label={`View history for ${v.sku}`} className={`${rowButton} border-[#0A0A0A]/35 text-[#333333] hover:border-[#0A0A0A] hover:bg-[#0A0A0A]/10`}>History</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!filtered.length && <tr><td colSpan={8} className="px-4 py-12 text-center text-sm text-[#5C5C5C]">No matching inventory variants.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] text-[#8A8A8A]">Showing {filtered.length} of {items.length} variants. Supplier and pickup information is private internal data.</p>
      </section>

      {drawerId && current && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button type="button" aria-label="Close panel" onClick={() => setDrawerId(null)} className="absolute inset-0 bg-black/60" />
          <aside role="dialog" aria-modal="true" aria-labelledby="stock-drawer-title" className="relative flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-[#0A0A0A]/30 bg-[#EFEFEF] shadow-2xl">
            <header className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#0A0A0A]/20 bg-[#EFEFEF] px-5 py-4">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#0A0A0A]">Stock · Variant</p>
                <h2 id="stock-drawer-title" className="mt-1 truncate font-display text-xl">{current.title}</h2>
                <p className="mt-1 font-mono text-xs text-[#5C5C5C]">{current.sku} · {[current.size, current.colorName].filter(Boolean).join(" / ") || "Default"}</p>
              </div>
              <button type="button" onClick={() => setDrawerId(null)} className="shrink-0 border border-[#0A0A0A]/35 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] hover:border-[#0A0A0A]">Close</button>
            </header>

            <div role="tablist" aria-label="Stock panel" className="grid grid-cols-2 border-b border-[#0A0A0A]/20 text-xs uppercase tracking-[0.14em]">
              {(["adjust", "history"] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={mode === tab}
                  onClick={() => setMode(tab)}
                  className={`py-3 transition ${mode === tab ? "border-b-2 border-[#0A0A0A] text-[#0A0A0A]" : "text-[#5C5C5C] hover:text-[#0A0A0A]"}`}
                >
                  {tab === "adjust" ? "Adjust stock" : "Movement history"}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-px bg-[#0A0A0A]/15 text-center">
              <div className="bg-[#FFFFFF] px-3 py-4"><p className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Available</p><p className="mt-1.5 font-display text-2xl tabular-nums text-[#0A0A0A]">{current.stock}</p></div>
              <div className="bg-[#FFFFFF] px-3 py-4"><p className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Threshold</p><p className="mt-1.5 font-display text-2xl tabular-nums">{current.threshold}</p></div>
              <div className="bg-[#FFFFFF] px-3 py-4"><p className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Health</p><p className={`mt-2 text-xs uppercase tracking-wider ${stockState(current) === "OUT" ? "text-red-800" : stockState(current) === "LOW" ? "text-amber-800" : "text-emerald-800"}`}>{stockState(current) === "OUT" ? "Out" : stockState(current) === "LOW" ? "Low" : "Healthy"}</p></div>
            </div>

            {mode === "adjust" && (
            <section role="tabpanel" aria-labelledby="adjust-heading" className="space-y-4 px-5 py-6">
              <h3 id="adjust-heading" className="font-display text-lg">Adjust stock</h3>
              <label className={labelCls}>
                Change (+ add / − remove)
                <input type="number" step="1" inputMode="numeric" autoFocus value={delta} onChange={(e) => setDelta(e.target.value)} placeholder="e.g. 12 or -2" className={`${field} normal-case tracking-normal`} />
              </label>
              <label className={labelCls}>
                Reason / audit note
                <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={3} placeholder="Purchase received, damaged stock, cycle count…" className={`${field} normal-case tracking-normal`} />
              </label>
              <div className="flex items-center justify-between border border-[#0A0A0A]/15 bg-[#EFEFEF] px-4 py-3 text-xs">
                <span className="text-[#5C5C5C]">New stock will be</span>
                <strong className={`font-display text-lg tabular-nums ${projected !== null && projected < 0 ? "text-red-800" : "text-[#0A0A0A]"}`}>{projected ?? "—"}</strong>
              </div>
              {adjustProblem && <p className="text-xs text-amber-800" aria-live="polite">{adjustProblem}</p>}
              {drawerMessage && (
                <p role="status" aria-live="polite" className={`border px-3 py-2 text-xs ${drawerMessage.tone === "ok" ? "border-emerald-700/40 bg-emerald-50/20 text-emerald-800" : "border-red-500/30 bg-red-50/20 text-red-800"}`}>{drawerMessage.text}</p>
              )}
              <button
                type="button"
                disabled={busy || !amountValid || !note.trim() || Boolean(adjustProblem)}
                onClick={() => void submitAdjustment()}
                className="w-full bg-[#0A0A0A] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? "Saving…" : "Confirm stock change"}
              </button>
              <p className="text-[11px] leading-5 text-[#8A8A8A]">Each change creates an inventory movement and an owner audit record. Stock never drops below zero.</p>
            </section>
            )}

            {mode === "history" && (
            <section role="tabpanel" aria-labelledby="history-heading" className="px-5 py-6">
              <h3 id="history-heading" className="font-display text-lg">Movement history</h3>
              {historyLoading ? (
                <p className="mt-4 text-sm text-[#8A8A8A]">Loading history…</p>
              ) : (
                <ul className="mt-3 divide-y divide-[#0A0A0A]/15">
                  {movements.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate text-[#0A0A0A]">{m.reason.replaceAll("_", " ").toLowerCase()}</p>
                        <p className="mt-0.5 text-xs text-[#8A8A8A]">{date(m.createdAt)}</p>
                      </div>
                      <strong className={`shrink-0 tabular-nums ${m.delta >= 0 ? "text-emerald-800" : "text-red-800"}`}>{m.delta > 0 ? "+" : ""}{m.delta}</strong>
                    </li>
                  ))}
                  {!movements.length && <li className="py-6 text-sm text-[#8A8A8A]">No movement history recorded yet.</li>}
                </ul>
              )}
            </section>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}
