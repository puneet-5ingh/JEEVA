"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const options: Record<string, string[]> = {
  ORDER_PLACED: ["PENDING_CONFIRMATION", "CONFIRMED", "CANCELLED"],
  PENDING_CONFIRMATION: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["PACKING", "CANCELLED"],
  PACKING: ["CANCELLED"],
  SHIPPED: ["OUT_FOR_DELIVERY"],
  OUT_FOR_DELIVERY: ["DELIVERED"],
  DELIVERED: ["RETURN_REQUESTED"],
};

function label(value: string) {
  return value.replaceAll("_", " ").toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function OrderStatusControl({
  orderId,
  currentStatus,
}: {
  orderId: string;
  currentStatus: string;
}) {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const available = options[currentStatus] ?? [];

  async function updateStatus() {
    if (!status) return;

    setLoading(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ status, note }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        setError(result.error || "Unable to update order.");
        return;
      }

      setMessage(
        status === "CANCELLED"
          ? "Order cancelled and inventory restored."
          : "Order status updated successfully.",
      );

      setStatus("");
      setNote("");
      router.refresh();
    } catch {
      setError("Connection error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (available.length === 0) {
    return (
      <p className="text-sm text-[#A7A198]">
        No further status transitions are available from this status.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="next-status" className="mb-2 block text-xs uppercase tracking-[0.16em] text-[#B99A68]">
          New order status
        </label>
        <select
          id="next-status"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="w-full border border-[#49433A] bg-[#090909] px-4 py-3 text-sm text-white outline-none focus:border-[#C7A46B]"
        >
          <option value="">Select next status</option>
          {available.map((value) => (
            <option key={value} value={value}>{label(value)}</option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="status-note" className="mb-2 block text-xs uppercase tracking-[0.16em] text-[#B99A68]">
          Internal note (optional)
        </label>
        <textarea
          id="status-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
          rows={3}
          placeholder="Add a note about this update..."
          className="w-full border border-[#49433A] bg-[#090909] px-4 py-3 text-sm text-white outline-none focus:border-[#C7A46B]"
        />
      </div>

      {status === "CANCELLED" && (
        <p className="border border-red-900/60 bg-red-950/20 p-3 text-xs text-red-300">
          Cancellation restores the ordered quantities to inventory. Orders with captured prepaid payments are blocked until refunds are handled.
        </p>
      )}

      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {message && <p role="status" className="text-sm text-green-300">{message}</p>}

      <button
        type="button"
        disabled={!status || loading}
        onClick={updateStatus}
        className="bg-[#C7A46B] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#090909] transition hover:bg-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-40"
      >
        {loading ? "Updating..." : "Update order"}
      </button>
    </div>
  );
}