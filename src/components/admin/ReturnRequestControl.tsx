"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const next: Record<string, string[]> = {
  REQUESTED: ["APPROVED", "REJECTED"],
  APPROVED: ["IN_TRANSIT"],
  IN_TRANSIT: ["RECEIVED"],
  RECEIVED: ["COMPLETED"],
  REJECTED: [],
  COMPLETED: [],
};
const labels: Record<string, string> = {
  APPROVED: "Approve return", REJECTED: "Reject return",
  IN_TRANSIT: "Return in transit", RECEIVED: "Item received",
  COMPLETED: "Complete return",
};

export default function ReturnRequestControl({ orderId, returnId, status, demo }: {
  orderId: string; returnId: string; status: string; demo: boolean;
}) {
  const router = useRouter();
  const [nextStatus, setNextStatus] = useState("");
  const [note, setNote] = useState("");
  const [restock, setRestock] = useState("yes");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const options = next[status] ?? [];
  async function save() {
    setError("");
    if (!nextStatus || !options.includes(nextStatus)) return;
    if (nextStatus === "REJECTED" && !note.trim()) { setError("Rejection reason is required."); return; }
    if (nextStatus === "COMPLETED" && restock === "no" && !note.trim()) { setError("Add an inspection note when the item is not being restocked."); return; }
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/returns/${encodeURIComponent(returnId)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ status: nextStatus, decisionNote: note.trim() || undefined, ...(nextStatus === "COMPLETED" ? { restock: restock === "yes" } : {}) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to update return.");
      setNextStatus(""); setNote(""); setRestock("yes"); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Network error."); }
    finally { setBusy(false); }
  }
  return <div className="mt-4 border-t border-[#B99A68]/15 pt-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-[#E8D8BD]">Return status: {status.replaceAll("_"," ")}</p><span className="text-[10px] uppercase tracking-wider text-[#B99A68]">Qty workflow</span></div>
    {options.length > 0 && !demo ? <div className="mt-3 space-y-3">
      <select value={nextStatus} onChange={e=>setNextStatus(e.target.value)} className="w-full border border-[#49433A] bg-[#090909] px-3 py-3 text-sm text-white"><option value="">Select action</option>{options.map(v=><option key={v} value={v}>{labels[v]}</option>)}</select>
      {nextStatus === "COMPLETED" && <div className="space-y-2 border border-[#B99A68]/20 p-3">
        <p className="text-xs font-medium text-[#E8D8BD]">Returned item inspection</p>
        <select value={restock} onChange={e=>setRestock(e.target.value)} className="w-full border border-[#49433A] bg-[#090909] px-3 py-3 text-sm text-white">
          <option value="yes">Pass inspection — return quantity to sellable stock</option>
          <option value="no">Fail inspection — do not add to sellable stock</option>
        </select>
        <p className="text-[10px] text-[#A7A198]">Stock is restored only when you explicitly pass inspection. Failed / damaged items remain excluded from sellable stock.</p>
      </div>}
      <textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={500} rows={2} placeholder={nextStatus==="REJECTED" ? "Required rejection reason" : nextStatus==="COMPLETED" && restock==="no" ? "Required inspection / damage note" : "Internal decision / inspection note"} className="w-full border border-[#49433A] bg-[#090909] px-3 py-3 text-sm text-white"/>
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
      <button type="button" disabled={busy || !nextStatus} onClick={save} className="bg-[#C7A46B] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black disabled:opacity-40">{busy ? "Saving..." : "Save return update"}</button>
    </div> : <p className="mt-2 text-xs text-[#777168]">{demo ? "Demo order: read-only." : "No further return actions available."}</p>}
  </div>;
}
