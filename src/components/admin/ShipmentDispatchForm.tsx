"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ShipmentDispatchForm({
  orderId,
  shipmentId,
}: {
  orderId: string;
  shipmentId: string;
}) {
  const router = useRouter();
  const [courier, setCourier] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [estimatedDate, setEstimatedDate] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function dispatchShipment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (trackingUrl && !trackingUrl.startsWith("https://")) {
      setError("Tracking URL must start with https://");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}/shipment`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            shipmentId,
            courier,
            trackingNumber,
            ...(trackingUrl ? { trackingUrl } : {}),
            ...(estimatedDate
              ? { estimatedDeliveryAt: new Date(`${estimatedDate}T12:00:00`).toISOString() }
              : {}),
            ...(note ? { note } : {}),
          }),
        },
      );

      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.error || "Unable to dispatch this order.");
      }

      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong.",
      );
    } finally {
      setLoading(false);
    }
  }

  const fieldClass =
    "mt-2 w-full border border-[#B99A68]/30 bg-[#0B0B0B] px-3 py-3 text-sm text-[#E8D8BD] outline-none focus:border-[#D9BD8D]";

  return (
    <form onSubmit={dispatchShipment} className="mt-6 border-t border-[#B99A68]/20 pt-5">
      <h3 className="font-display text-xl text-[#E8D8BD]">
        Dispatch shipment
      </h3>
      <p className="mt-2 text-xs leading-5 text-[#A7A198]">
        Confirm the courier handover details before marking this order as shipped.
      </p>

      <label className="mt-5 block text-xs text-[#A7A198]">
        Courier name *
        <input
          required
          minLength={2}
          maxLength={80}
          value={courier}
          onChange={(event) => setCourier(event.target.value)}
          placeholder="e.g. Delhivery"
          className={fieldClass}
        />
      </label>

      <label className="mt-4 block text-xs text-[#A7A198]">
        Tracking number *
        <input
          required
          minLength={3}
          maxLength={100}
          value={trackingNumber}
          onChange={(event) => setTrackingNumber(event.target.value)}
          placeholder="Enter AWB / tracking number"
          className={fieldClass}
        />
      </label>

      <label className="mt-4 block text-xs text-[#A7A198]">
        Courier tracking URL
        <input
          type="url"
          value={trackingUrl}
          onChange={(event) => setTrackingUrl(event.target.value)}
          placeholder="https://..."
          className={fieldClass}
        />
      </label>

      <label className="mt-4 block text-xs text-[#A7A198]">
        Estimated delivery date
        <input
          type="date"
          min={new Date().toISOString().slice(0, 10)}
          value={estimatedDate}
          onChange={(event) => setEstimatedDate(event.target.value)}
          className={fieldClass}
        />
      </label>

      <label className="mt-4 block text-xs text-[#A7A198]">
        Dispatch note
        <textarea
          maxLength={500}
          rows={3}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Optional note"
          className={fieldClass}
        />
      </label>

      {error && (
        <p role="alert" className="mt-4 text-sm text-red-400">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={loading}
        className="mt-5 w-full bg-[#B99A68] px-5 py-3 text-xs font-semibold uppercase tracking-[0.15em] text-[#111111] transition hover:bg-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "Dispatching..." : "Confirm courier handover"}
      </button>
    </form>
  );
}