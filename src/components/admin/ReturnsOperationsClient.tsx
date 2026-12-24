"use client";

import { useMemo, useState } from "react";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

type Refund = { id: string; amount: number; status: string };
type Row = {
  id: string;
  orderId: string;
  orderNumber: string;
  email: string;
  customerName: string;
  product: string;
  sku: string;
  quantity: number;
  reason: string;
  details: string | null;
  status: string;
  decisionNote: string | null;
  isDemo: boolean;
  createdAt: string;
  refunds: Refund[];
};
type Draft = { status: string; note: string; restock: string };

const STATUSES = ["REQUESTED", "APPROVED", "REJECTED", "IN_TRANSIT", "RECEIVED", "COMPLETED"];
const transitions: Record<string, string[]> = {
  REQUESTED: ["APPROVED", "REJECTED"],
  APPROVED: ["IN_TRANSIT"],
  IN_TRANSIT: ["RECEIVED"],
  RECEIVED: ["COMPLETED"],
  REJECTED: [],
  COMPLETED: [],
};
const STATUS_TONE: Record<string, string> = {
  REQUESTED: "border-amber-500/40 text-amber-800",
  APPROVED: "border-sky-500/40 text-sky-800",
  IN_TRANSIT: "border-sky-500/40 text-sky-800",
  RECEIVED: "border-violet-500/40 text-violet-800",
  COMPLETED: "border-emerald-600/40 text-emerald-800",
  REJECTED: "border-red-500/40 text-red-800",
};
const REFUND_TONE: Record<string, string> = {
  PROCESSED: "text-emerald-800",
  PENDING: "text-amber-800",
  FAILED: "text-red-800",
};
const money = (v: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(v);
const when = (v: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(v));
const label = (v: string) => v.replaceAll("_", " ").toLowerCase();
const fieldCls = "w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2.5 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A] disabled:opacity-50";

export default function ReturnsOperationsClient({ initial }: { initial: Row[] }) {
  const [rows, setRows] = useState(initial);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const visible = useMemo(
    () =>
      rows.filter((r) => {
        const q = query.trim().toLowerCase();
        const match = !q || [r.orderNumber, r.email, r.customerName, r.product, r.sku, r.reason].some((x) => x.toLowerCase().includes(q));
        return match && (filter === "ALL" || r.status === filter);
      }),
    [rows, query, filter],
  );
  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const r of rows) map[r.status] = (map[r.status] ?? 0) + 1;
    return map;
  }, [rows]);

  function draft(r: Row): Draft {
    return drafts[r.id] || { status: transitions[r.status]?.[0] || r.status, note: "", restock: "" };
  }
  function patchDraft(r: Row, change: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [r.id]: { ...draft(r), ...change } }));
  }

  async function save(r: Row) {
    const d = draft(r);
    if (!transitions[r.status]?.includes(d.status)) { setMessage("That return transition is not allowed."); return; }
    if (d.status === "REJECTED" && !d.note.trim()) { setMessage("A reason is required to reject a return."); return; }
    if (d.status === "COMPLETED" && !d.restock) { setMessage("Choose whether the inspected item should return to sellable stock."); return; }
    if (d.status === "COMPLETED" && d.restock === "NO" && !d.note.trim()) { setMessage("Add an inspection note when the item is not being restocked."); return; }
    if (r.isDemo) { setMessage("Demo order return records are read-only."); return; }
    if (!window.confirm("Confirm return status change to " + label(d.status) + "?")) return;

    setBusy(r.id);
    setMessage("");
    try {
      const response = await fetch("/api/admin/orders/" + encodeURIComponent(r.orderId) + "/returns/" + encodeURIComponent(r.id), {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: d.status,
          decisionNote: d.note.trim() || undefined,
          ...(d.status === "COMPLETED" ? { restock: d.restock === "YES" } : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Return update failed.");
      setRows((cur) => cur.map((x) => (x.id === r.id ? { ...x, status: data.status, decisionNote: d.note.trim() || null } : x)));
      setDrafts((current) => { const next = { ...current }; delete next[r.id]; return next; });
      setMessage(
        data.inventoryRestocked
          ? "Return completed. " + data.restockedQuantity + " units added back to stock."
          : "Return status updated and customer notification queued.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Return update failed.");
    } finally {
      setBusy(null);
    }
  }

  function exportCsv() {
    const lines = [
      ["Order", "Customer", "Product", "SKU", "Quantity", "Reason", "Status", "Refunds", "Requested"],
      ...visible.map((r) => [r.orderNumber, r.email, r.product, r.sku, r.quantity, r.reason, r.status, r.refunds.map((x) => x.status + ":" + x.amount).join(" | "), r.createdAt]),
    ];
    const csv = "\uFEFF" + lines.map((a) => a.map((x) => '"' + String(x ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "jeeva-returns.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const stats = [
    { key: "ALL", label: "Total loaded", value: rows.length },
    { key: "REQUESTED", label: "Awaiting review", value: counts.REQUESTED ?? 0 },
    { key: "IN_TRANSIT", label: "In transit", value: counts.IN_TRANSIT ?? 0 },
    { key: "COMPLETED", label: "Completed", value: counts.COMPLETED ?? 0 },
  ];

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="After-sales · Operations"
        title="Returns & refunds"
        description="Item-level return decisions, inspection, optional restock and refund visibility."
        actions={
          <button type="button" onClick={exportCsv} disabled={!visible.length} className="border border-[#0A0A0A]/40 px-4 py-2.5 text-[11px] uppercase tracking-wider text-[#0A0A0A] transition hover:border-[#0A0A0A] disabled:opacity-40">
            Export filtered CSV
          </button>
        }
      />

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${rows.filter((r) => r.status === "REQUESTED").length ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}>
        <span>{rows.filter((r) => r.status === "REQUESTED").length ? `${rows.filter((r) => r.status === "REQUESTED").length} return requests waiting for a decision` : "No return request is waiting for a decision"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · after-sales</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Returns brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
          {rows.length} return requests loaded · {rows.filter((r) => r.status === "REQUESTED").length} awaiting decision · {visible.length} showing with the current filter.
        </p>
      </section>

      <section aria-label="Return status filters" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const active = filter === stat.key;
          return (
            <button
              key={stat.key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(stat.key)}
              className={`border bg-[#FFFFFF] p-5 text-left transition hover:border-[#0A0A0A]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] ${active ? "border-[#0A0A0A]" : "border-[#0A0A0A]/20"}`}
            >
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">{stat.label}</p>
              <p className="mt-3 font-display text-3xl tabular-nums text-[#0A0A0A]">{stat.value}</p>
              <p className="mt-2 text-[10px] text-[#8A8A8A]">{active ? "Showing this status" : "Click to filter"}</p>
            </button>
          );
        })}
      </section>

      <section aria-label="Search and filter" className="mt-6 flex flex-col gap-2 border border-[#0A0A0A]/20 bg-[#FFFFFF] p-3 sm:flex-row">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search order, customer, product, SKU or reason"
          aria-label="Search returns"
          className="min-w-0 flex-1 border border-[#0A0A0A]/25 bg-[#EFEFEF] px-4 py-2.5 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]"
        />
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by status" className="border border-[#0A0A0A]/25 bg-[#EFEFEF] px-4 py-2.5 text-sm text-[#0A0A0A] [color-scheme:dark]">
          <option value="ALL">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
      </section>

      {message && (
        <div role="status" aria-live="polite" className="mt-4 border border-[#0A0A0A]/30 bg-[#F5F5F5] px-4 py-3 text-sm text-[#0A0A0A]">{message}</div>
      )}

      <div className="mt-6 space-y-4">
        {visible.map((r, index) => {
          const d = draft(r);
          const next = transitions[r.status] || [];
          const actionable = next.length > 0 && !r.isDemo;
          return (
            <article key={r.id} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <span className="shrink-0 tabular-nums text-xs text-[#8A8A8A]">#{index + 1}</span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={"/admin/orders/" + r.orderId} className="font-medium text-[#0A0A0A] underline underline-offset-4">{r.orderNumber}</a>
                    <span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider ${STATUS_TONE[r.status] ?? "border-stone-500/40 text-stone-300"}`}>{label(r.status)}</span>
                    {r.isDemo && <span className="border border-amber-500/40 px-2 py-0.5 text-[10px] uppercase tracking-wider text-amber-800">Demo · read only</span>}
                  </div>
                  <h2 className="mt-2 text-lg">{r.product}</h2>
                  <p className="mt-1 text-xs text-[#5C5C5C]">{r.sku} · Qty {r.quantity} · {r.customerName || r.email} · {when(r.createdAt)}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#8A8A8A]">Refunds</p>
                  {r.refunds.length ? (
                    r.refunds.map((x) => (
                      <p key={x.id} className="mt-1 tabular-nums">
                        <span className={REFUND_TONE[x.status] ?? "text-[#5C5C5C]"}>{label(x.status)}</span>
                        <span className="text-[#333333]"> · {money(x.amount)}</span>
                      </p>
                    ))
                  ) : (
                    <p className="mt-1 text-[#5C5C5C]">No refund record</p>
                  )}
                </div>
              </div>

              <div className="mt-5 grid gap-4 border-t border-[#0A0A0A]/15 pt-5 md:grid-cols-2">
                <div className="space-y-2 text-sm">
                  <p><span className="text-[#5C5C5C]">Reason:</span> {r.reason}</p>
                  {r.details && <p className="text-[#5C5C5C]">{r.details}</p>}
                  {r.decisionNote && <p className="border-l-2 border-[#0A0A0A]/50 pl-3 text-xs text-[#0A0A0A]">Previous decision: {r.decisionNote}</p>}
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="sr-only" htmlFor={`status-${r.id}`}>Next status for {r.orderNumber}</label>
                  <select id={`status-${r.id}`} disabled={!next.length || r.isDemo} value={d.status} onChange={(e) => patchDraft(r, { status: e.target.value })} className={fieldCls}>
                    {(next.length ? next : [r.status]).map((s) => <option key={s} value={s}>{label(s)}</option>)}
                  </select>
                  <input
                    value={d.note}
                    onChange={(e) => patchDraft(r, { note: e.target.value })}
                    placeholder={d.status === "REJECTED" ? "Required rejection reason" : "Decision / inspection note"}
                    maxLength={500}
                    disabled={!actionable}
                    aria-label="Decision or inspection note"
                    className={fieldCls}
                  />
                  {d.status === "COMPLETED" && (
                    <select value={d.restock} onChange={(e) => patchDraft(r, { restock: e.target.value })} disabled={!actionable} aria-label="Restock decision" className={`${fieldCls} sm:col-span-2`}>
                      <option value="">Restock decision required</option>
                      <option value="YES">Restock sellable units</option>
                      <option value="NO">Do not restock (damaged / unsellable)</option>
                    </select>
                  )}
                  <button
                    type="button"
                    disabled={busy === r.id || !actionable}
                    onClick={() => void save(r)}
                    className="bg-[#0A0A0A] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-40 sm:col-span-2"
                  >
                    {busy === r.id ? "Saving…" : "Save return decision"}
                  </button>
                </div>
              </div>
            </article>
          );
        })}

        {!visible.length && (
          <div className="border border-dashed border-[#0A0A0A]/25 p-12 text-center text-sm text-[#5C5C5C]">No matching return requests.</div>
        )}
      </div>

      <p className="mt-8 border-l-2 border-[#0A0A0A]/60 bg-[#FFFFFF] p-4 text-xs leading-5 text-[#5C5C5C]">
        Showing up to 300 requests. Return inspection does not automatically mark a refund as processed; verify provider or bank confirmation separately.
      </p>
    </main>
  );
}
