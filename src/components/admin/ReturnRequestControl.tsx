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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const options = next[status] ?? [];
  async function save() {
    setError("");
    if (!nextStatus || !options.includes(nextStatus)) return;
    if (nextStatus === "REJECTED" && !note.trim()) { setError("Rejection reason is required."); return; }
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/returns/${encodeURIComponent(returnId)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, credentials: "same-origin",
        body: JSON.stringify({ status: nextStatus, decisionNote: note.trim() || undefined }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Unable to update return.");
      setNextStatus(""); setNote(""); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Network error."); }
    finally { setBusy(false); }
  }
  return <div className="mt-4 border-t border-[#B99A68]/15 pt-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-[#E8D8BD]">Return status: {status.replaceAll("_"," ")}</p><span className="text-[10px] uppercase tracking-wider text-[#B99A68]">Qty workflow</span></div>
    {options.length > 0 && !demo ? <div className="mt-3 space-y-3">
      <select value={nextStatus} onChange={e=>setNextStatus(e.target.value)} className="w-full border border-[#49433A] bg-[#090909] px-3 py-3 text-sm text-white"><option value="">Select action</option>{options.map(v=><option key={v} value={v}>{labels[v]}</option>)}</select>
      <textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={500} rows={2} placeholder={nextStatus==="REJECTED" ? "Required rejection reason" : "Internal decision / inspection note"} className="w-full border border-[#49433A] bg-[#090909] px-3 py-3 text-sm text-white"/>
      {error && <p role="alert" className="text-xs text-red-300">{error}</p>}
      <button type="button" disabled={busy || !nextStatus} onClick={save} className="bg-[#C7A46B] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-black disabled:opacity-40">{busy ? "Saving..." : "Save return update"}</button>
    </div> : <p className="mt-2 text-xs text-[#777168]">{demo ? "Demo order: read-only." : "No further return actions available."}</p>}
  </div>;
}
