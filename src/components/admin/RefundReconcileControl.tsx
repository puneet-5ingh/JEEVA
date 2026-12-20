"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RefundReconcileControl(props: {
  orderId: string;
  refundId: string;
  status: string;
  providerRefundId: string | null;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  if (props.status !== "PENDING" || !props.providerRefundId) return null;

  async function reconcile() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        "/api/admin/orders/" + encodeURIComponent(props.orderId) + "/refunds/" + encodeURIComponent(props.refundId) + "/reconcile",
        { method: "POST", credentials: "same-origin" },
      );
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not check gateway status.");
      setMessage("Gateway status: " + data.status);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Reconciliation failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button type="button" onClick={reconcile} disabled={busy} className="border border-[#B99A68]/40 px-4 py-2 text-[10px] uppercase tracking-[0.16em] text-[#E7C990] transition hover:border-[#E7C990] disabled:cursor-not-allowed disabled:opacity-40">
        {busy ? "Checking…" : "Refresh Razorpay status"}
      </button>
      {message && <p role="status" className="text-[11px] text-emerald-300">{message}</p>}
      {error && <p role="alert" className="text-[11px] text-red-300">{error}</p>}
    </div>
  );
}
