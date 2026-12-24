"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { REPORT_REASONS } from "@/lib/content-reports";

/** Small "Report" link for a listing or a review. Signed-in buyers only; goes to the JEEVA moderation queue. */
export default function ReportButton({ targetType, targetId, label = "Report" }: { targetType: "PRODUCT" | "REVIEW"; targetId: string; label?: string }) {
  const router = useRouter();
  const reasons = REPORT_REASONS.filter((r) => (r.for as readonly string[]).includes(targetType));
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<string>(reasons[0]?.value ?? "OTHER");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function send() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetType, targetId, reason, details: details || null }) });
      if (response.status === 401) {
        router.push(`/account/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      const result = await response.json().catch(() => ({}));
      setMessage(response.ok ? result.message || "Thank you. Our team will review this." : result.error || "Could not send the report.");
      if (response.ok) setOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="relative inline-block">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="text-[11px] text-neutral-500 underline underline-offset-4 hover:text-neutral-800">
        {label}
      </button>
      {message && !open && <span role="status" className="ml-2 text-[11px] text-neutral-600">{message}</span>}
      {open && (
        <span className="absolute left-0 z-20 mt-2 block w-72 border border-neutral-200 bg-white p-3 text-left shadow-lg">
          <label className="block text-[11px] text-neutral-600">Reason
            <select value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full border border-neutral-300 bg-white p-2 text-xs">
              {reasons.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label className="mt-2 block text-[11px] text-neutral-600">Details (optional)
            <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} rows={2} className="mt-1 w-full border border-neutral-300 p-2 text-xs" />
          </label>
          {message && <span className="mt-2 block text-[11px] text-red-700">{message}</span>}
          <span className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="px-3 py-1.5 text-[11px] text-neutral-600">Cancel</button>
            <button type="button" disabled={busy} onClick={send} className="rounded-full bg-onyx px-3.5 py-1.5 text-[11px] uppercase tracking-wider text-white disabled:opacity-50">{busy ? "Sending…" : "Send report"}</button>
          </span>
        </span>
      )}
    </span>
  );
}
