"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const next: Record<string, string[]> = {
  REQUESTED: ["APPROVED", "REJECTED"],
  APPROVED: ["IN_TRANSIT"],
  IN_TRANSIT: ["RECEIVED"],
  RECEIVED: [],
  REJECTED: [],
  COMPLETED: [],
};
const labels: Record<string, string> = {
  APPROVED: "Approve return", REJECTED: "Reject return",
  IN_TRANSIT: "Return in transit", RECEIVED: "Item received",
};
const conditionLabels: Record<string, string> = {
  GOOD: "Good — fit for sale",
  MIXED: "Mixed — some units fit for sale",
  USED: "Used / opened",
  DAMAGED: "Damaged",
  WRONG_ITEM: "Wrong item returned",
  MISSING_PARTS: "Missing parts or accessories",
};

export type ReturnInspectionView = {
  condition: string;
  restockQty: number;
  damagedQty: number;
  note: string | null;
  inspectedAt: string;
};

export default function ReturnRequestControl({ orderId, returnId, status, demo, quantity, inspection }: {
  orderId: string; returnId: string; status: string; demo: boolean; quantity: number; inspection: ReturnInspectionView | null;
}) {
  const router = useRouter();
  const [nextStatus, setNextStatus] = useState("");
  const [note, setNote] = useState("");
  const [restock, setRestock] = useState(String(quantity));
  const [condition, setCondition] = useState("GOOD");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const options = next[status] ?? [];
  const base = `/api/admin/orders/${encodeURIComponent(orderId)}/returns/${encodeURIComponent(returnId)}`;
  const field = "w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68] disabled:opacity-50";

  async function send(url: string, method: "PATCH" | "POST", body: unknown) {
    const response = await fetch(url, {
      method, headers: { "Content-Type": "application/json" }, credentials: "same-origin", body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Unable to update return.");
    return data;
  }

  async function saveStatus() {
    setError("");
    if (!nextStatus || !options.includes(nextStatus)) return;
    if (nextStatus === "REJECTED" && !note.trim()) { setError("Rejection reason is required."); return; }
    setBusy(true);
    try {
      await send(base, "PATCH", { status: nextStatus, decisionNote: note.trim() || undefined });
      setNextStatus(""); setNote(""); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Network error."); }
    finally { setBusy(false); }
  }

  async function saveInspection() {
    setError("");
    const restockQty = Number(restock);
    if (!Number.isInteger(restockQty) || restockQty < 0 || restockQty > quantity) {
      setError(`Restock quantity must be a whole number between 0 and ${quantity}.`); return;
    }
    const damagedQty = quantity - restockQty;
    if (condition === "GOOD" && damagedQty > 0) {
      setError("Condition is Good, but some units are marked damaged. Change the condition or the quantity."); return;
    }
    if ((damagedQty > 0 || condition !== "GOOD") && !note.trim()) {
      setError("Add an inspection note for damaged or non-good items."); return;
    }
    setBusy(true);
    try {
      await send(`${base}/inspection`, "POST", { restockQty, damagedQty, condition, note: note.trim() || undefined });
      setNote(""); setRestock(String(quantity)); setCondition("GOOD"); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Network error."); }
    finally { setBusy(false); }
  }

  const inspectable = status === "RECEIVED" && !demo;
  const damagedPreview = Math.max(0, quantity - (Number(restock) || 0));

  return (
    <div className="mt-5 border-t border-[#B99A68]/15 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-[#E8D8BD]">Return status: <span className="text-[#E7C990]">{status.replaceAll("_", " ").toLowerCase()}</span></p>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]">Return workflow</span>
      </div>

      {inspection && (
        <div className="mt-3 space-y-1 border border-[#B99A68]/20 bg-[#090909] p-4 text-xs text-[#E8D8BD]">
          <p className="font-medium">Inspection: {conditionLabels[inspection.condition] ?? inspection.condition}</p>
          <p>Restocked to sellable stock: {inspection.restockQty} · Damaged (not sellable): {inspection.damagedQty}</p>
          {inspection.note && <p className="text-[#C9BFAE]">Note: {inspection.note}</p>}
          <p className="text-[#8F887E]">Recorded {new Date(inspection.inspectedAt).toLocaleString("en-IN")}</p>
        </div>
      )}

      {inspectable ? (
        <div className="mt-4 space-y-3">
          <p className="text-xs font-medium text-[#E8D8BD]">Quality check — {quantity} unit(s) returned</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
              Restock to sellable stock
              <input type="number" min={0} max={quantity} value={restock} onChange={(e) => setRestock(e.target.value)} aria-label="Restock quantity" className={`${field} normal-case tracking-normal`} />
            </label>
            <div className="grid gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
              Damaged (never sold)
              <p className="border border-[#B99A68]/25 bg-[#090909] px-3 py-2.5 text-sm normal-case tracking-normal text-[#F5F0E7]">{damagedPreview}</p>
            </div>
            <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#B99A68] sm:col-span-2">
              Condition
              <select value={condition} onChange={(e) => setCondition(e.target.value)} aria-label="Inspection condition" className={`${field} normal-case tracking-normal [color-scheme:dark]`}>
                {Object.entries(conditionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </div>
          <p className="text-[11px] leading-5 text-[#8F887E]">Only the quantity you enter as restock goes back to sellable stock. Damaged units stay in the warehouse and are never sold.</p>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} aria-label="Inspection note"
            placeholder={damagedPreview > 0 || condition !== "GOOD" ? "Required inspection note" : "Optional inspection note"} className={field} />
          {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 px-3 py-2 text-xs text-red-300">{error}</p>}
          <button type="button" disabled={busy} onClick={saveInspection}
            className="bg-[#C7A46B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-black transition hover:bg-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-40">
            {busy ? "Saving…" : "Record inspection and complete return"}
          </button>
        </div>
      ) : options.length > 0 && !demo ? (
        <div className="mt-4 space-y-3">
          <label className="grid gap-1.5 text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
            Next action
            <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)} className={`${field} normal-case tracking-normal [color-scheme:dark]`}>
              <option value="">Select action</option>
              {options.map((v) => <option key={v} value={v}>{labels[v]}</option>)}
            </select>
          </label>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} aria-label="Decision note"
            placeholder={nextStatus === "REJECTED" ? "Required rejection reason" : "Internal decision note"} className={field} />
          {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 px-3 py-2 text-xs text-red-300">{error}</p>}
          <button type="button" disabled={busy || !nextStatus} onClick={saveStatus}
            className="bg-[#C7A46B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-black transition hover:bg-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-40">
            {busy ? "Saving…" : "Save return update"}
          </button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-[#8F887E]">{demo ? "Demo order: read-only." : "No further return actions available."}</p>
      )}
    </div>
  );
}
