"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { transitions } from "@/lib/order-status-transitions";

const STEPS = ["ORDER_PLACED", "PENDING_CONFIRMATION", "CONFIRMED", "PROCESSING", "PACKING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"];

const DESCRIPTIONS: Record<string, string> = {
  PENDING_CONFIRMATION: "Waiting for confirmation (typically COD).",
  CONFIRMED: "Order accepted. Prepaid orders are confirmed only after payment is captured.",
  PROCESSING: "Being prepared for dispatch.",
  PACKING: "Packed and waiting for a courier booking.",
  CANCELLED: "Stops the order and restores stock. Requires a reason and confirmation.",
  PAYMENT_PENDING: "Waiting for the online payment to be captured.",
  ON_HOLD: "Paused by the team. Blocks courier booking and dispatch until moved back.",
  EXCEPTION: "Needs manual attention (stock, address or payment issue). Blocks dispatch.",
};

function label(value: string) {
  return value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function OrderStatusControl({ orderId, currentStatus }: { orderId: string; currentStatus: string }) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const available = transitions[currentStatus] ?? [];
  const isCancel = status === "CANCELLED";
  const cancelNeedsReason = isCancel && note.trim().length < 3;
  const canSubmit = Boolean(status) && !loading && (!isCancel || (confirmCancel && !cancelNeedsReason));
  const currentIndex = STEPS.indexOf(currentStatus);

  async function updateStatus() {
    if (!canSubmit) return;
    setLoading(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ status, note: note.trim() || undefined }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(result.error || "Unable to update order.");
        return;
      }
      setMessage(isCancel ? "Order cancelled and stock restored." : `Order moved to ${label(status)}.`);
      setStatus("");
      setNote("");
      setConfirmCancel(false);
      router.refresh();
    } catch {
      setError("Connection error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]">Progress</p>
        <ol className="mt-3 grid grid-cols-4 gap-1.5" aria-label="Order progress">
          {STEPS.map((step, index) => {
            const done = currentIndex >= 0 && index <= currentIndex;
            const current = step === currentStatus;
            return (
              <li key={step} className="min-w-0">
                <span className={`block h-1.5 ${done ? "bg-[#C7A46B]" : "bg-white/10"} ${current ? "ring-1 ring-[#E7C990]" : ""}`} aria-hidden="true" />
                <span className={`mt-1.5 block truncate text-[9px] uppercase tracking-[0.08em] ${current ? "text-[#E7C990]" : done ? "text-[#A7A198]" : "text-[#5E584F]"}`}>{label(step)}</span>
              </li>
            );
          })}
        </ol>
      </div>

      {available.length === 0 ? (
        <div className="border border-[#B99A68]/20 bg-[#090909] p-4 text-sm leading-6 text-[#A7A198]">
          {["SHIPPED", "OUT_FOR_DELIVERY"].includes(currentStatus)
            ? "This order is with the courier. Its progress is updated from the Shipping section (tracking events)."
            : currentStatus === "DELIVERED"
              ? "Delivered. If the customer wants to return an item, it is handled from the Returns section."
              : "No further status changes are available for this order."}
        </div>
      ) : (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-[10px] uppercase tracking-[0.16em] text-[#887B67]">Next step</legend>
          {available.map((value) => {
            const selected = status === value;
            const cancel = value === "CANCELLED";
            return (
              <label
                key={value}
                className={`flex cursor-pointer items-start gap-3 border p-3.5 transition ${selected ? (cancel ? "border-red-500/60 bg-red-950/20" : "border-[#C7A46B] bg-[#C7A46B]/10") : "border-[#B99A68]/20 hover:border-[#B99A68]/50"}`}
              >
                <input
                  type="radio"
                  name="next-status"
                  value={value}
                  checked={selected}
                  onChange={() => { setStatus(value); setConfirmCancel(false); setError(""); setMessage(""); }}
                  className="mt-1 accent-[#C7A46B]"
                />
                <span className="min-w-0">
                  <span className={`block text-sm font-medium ${cancel ? "text-red-200" : "text-[#F5F0E7]"}`}>{label(value)}</span>
                  {DESCRIPTIONS[value] && <span className="mt-1 block text-xs leading-5 text-[#8F887E]">{DESCRIPTIONS[value]}</span>}
                </span>
              </label>
            );
          })}
        </fieldset>
      )}

      {available.length > 0 && (
        <>
          <label className="grid gap-2">
            <span className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]">
              {isCancel ? "Reason for cancellation (required)" : "Internal note (optional)"}
            </span>
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={500}
              rows={3}
              placeholder={isCancel ? "Why is this order being cancelled?" : "Visible in the order history only."}
              className="w-full border border-[#B99A68]/25 bg-[#090909] px-4 py-3 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]"
            />
            <span className="text-right text-[10px] text-[#5E584F]">{note.length}/500</span>
          </label>

          {isCancel && (
            <div className="space-y-3 border border-red-500/30 bg-red-950/20 p-4">
              <p className="text-xs leading-5 text-red-200">
                Cancelling restores ordered quantities to stock. Orders with a captured payment cannot be cancelled here; they need the refund flow.
              </p>
              <label className="flex items-start gap-2 text-xs text-red-100">
                <input type="checkbox" checked={confirmCancel} onChange={(event) => setConfirmCancel(event.target.checked)} className="mt-0.5 accent-red-500" />
                I understand this cancels order and restores stock.
              </label>
              {cancelNeedsReason && <p className="text-[11px] text-red-300">Add a reason of at least 3 characters.</p>}
            </div>
          )}

          {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 px-3 py-2 text-xs text-red-200">{error}</p>}
          {message && <p role="status" className="border border-emerald-700/40 bg-emerald-950/20 px-3 py-2 text-xs text-emerald-200">{message}</p>}

          <button
            type="button"
            disabled={!canSubmit}
            onClick={updateStatus}
            className={`w-full px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] transition disabled:cursor-not-allowed disabled:opacity-40 ${isCancel ? "bg-red-600 text-white hover:bg-red-500" : "bg-[#C7A46B] text-[#090909] hover:bg-[#D9BD8D]"}`}
          >
            {loading ? "Updating…" : status ? `Move to ${label(status)}` : "Select a next step"}
          </button>
        </>
      )}
    </div>
  );
}
