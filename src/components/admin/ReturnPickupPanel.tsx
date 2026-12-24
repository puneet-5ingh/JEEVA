"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  orderId: string;
  returnId: string;
  returnStatus: string;
  pickup: { state: string; trackingNumber: string | null; courier: string | null; providerStatus: string | null; lastProviderError: string | null } | null;
  shiprocketConfigured: boolean;
  demo: boolean;
};

const btn = "border border-[#0A0A0A]/50 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] hover:bg-[#0A0A0A]/15 disabled:opacity-40";

export default function ReturnPickupPanel({ orderId, returnId, returnStatus, pickup, shiprocketConfigured, demo }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (demo || !shiprocketConfigured) return null;

  const active = pickup && !["FAILED", "CANCELLED"].includes(pickup.state);
  const needsAwb = returnStatus === "APPROVED" && pickup?.state === "CREATED" && !pickup.trackingNumber;
  const canBook = needsAwb || (returnStatus === "APPROVED" && (!pickup || ["FAILED", "CANCELLED", "UNCERTAIN", "CREATING"].includes(pickup.state)));
  const canCancel = pickup && ["CREATED", "AWB_ASSIGNED"].includes(pickup.state);

  async function call(action: "book" | "sync" | "cancel") {
    if (action === "cancel" && !window.confirm("Cancel this reverse pickup?")) return;
    setBusy(action);
    setMsg(null);
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/returns/${encodeURIComponent(returnId)}/pickup`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };
      setMsg({ ok: response.ok && data.ok !== false, text: data.message || data.error || "Done." });
      router.refresh();
    } catch {
      setMsg({ ok: false, text: "Network error. Refresh to see the latest state." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-3 border border-[#0A0A0A]/20 bg-[#EFEFEF] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Courier reverse pickup</p>
        <span className="text-xs text-[#5C5C5C]">{pickup ? pickup.state.replaceAll("_", " ").toLowerCase() : "not booked"}</span>
      </div>
      {pickup?.trackingNumber && (
        <p className="mt-2 text-xs text-[#5C5C5C]">
          {pickup.courier ?? "Courier"} · AWB <span className="font-mono text-[#0A0A0A]">{pickup.trackingNumber}</span>
          {pickup.providerStatus ? ` · ${pickup.providerStatus}` : ""}
        </p>
      )}
      {pickup?.lastProviderError && <p className="mt-2 text-xs text-red-800">{pickup.lastProviderError}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {canBook && (
          <button type="button" className={btn} disabled={busy !== null} onClick={() => void call("book")}>
            {busy === "book" ? "Working…" : needsAwb ? "Assign AWB" : pickup && ["UNCERTAIN", "CREATING"].includes(pickup.state) ? "Reconcile pickup" : "Book reverse pickup"}
          </button>
        )}
        {active && pickup?.trackingNumber && (
          <button type="button" className={btn} disabled={busy !== null} onClick={() => void call("sync")}>
            {busy === "sync" ? "Syncing…" : "Sync pickup"}
          </button>
        )}
        {canCancel && (
          <button type="button" className={btn} disabled={busy !== null} onClick={() => void call("cancel")}>
            {busy === "cancel" ? "Cancelling…" : "Cancel pickup"}
          </button>
        )}
      </div>
      {msg && <p role="status" className={`mt-2 text-xs ${msg.ok ? "text-emerald-800" : "text-red-800"}`}>{msg.text}</p>}
    </div>
  );
}
