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
    "mt-2 w-full border border-[#0A0A0A]/30 bg-[#EFEFEF] px-3 py-3 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";

  return (
    <form onSubmit={dispatchShipment} className="mt-6 border-t border-[#0A0A0A]/20 pt-5">
      <h3 className="font-display text-xl text-[#0A0A0A]">
        Dispatch shipment
      </h3>
      <p className="mt-2 text-xs leading-5 text-[#5C5C5C]">
        Confirm the courier handover details before marking this order as shipped.
      </p>

      <label className="mt-5 block text-xs text-[#5C5C5C]">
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

      <label className="mt-4 block text-xs text-[#5C5C5C]">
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

      <label className="mt-4 block text-xs text-[#5C5C5C]">
        Courier tracking URL
        <input
          type="url"
          value={trackingUrl}
          onChange={(event) => setTrackingUrl(event.target.value)}
          placeholder="https://..."
          className={fieldClass}
        />
      </label>

      <label className="mt-4 block text-xs text-[#5C5C5C]">
        Estimated delivery date
        <input
          type="date"
          min={new Date().toISOString().slice(0, 10)}
          value={estimatedDate}
          onChange={(event) => setEstimatedDate(event.target.value)}
          className={fieldClass}
        />
      </label>

      <label className="mt-4 block text-xs text-[#5C5C5C]">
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
        className="mt-5 w-full bg-[#0A0A0A] px-5 py-3 text-xs font-semibold uppercase tracking-[0.15em] text-[#FFFFFF] transition hover:bg-[#0A0A0A] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? "Dispatching..." : "Confirm courier handover"}
      </button>
    </form>
  );
}