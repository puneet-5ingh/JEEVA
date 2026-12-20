"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type ShipmentEvent = {
  status: string;
  location: string | null;
  note: string | null;
  occurredAt: string;
};

type Props = {
  orderId: string;
  shipmentId: string;
  shipmentStatus: string;
  events: ShipmentEvent[];
  disabled?: boolean;
};

const transitions: Record<string, string[]> = {
  PICKED_UP: ["IN_TRANSIT", "FAILED", "LOST", "DAMAGED"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "FAILED", "LOST", "DAMAGED", "RETURNED_TO_SENDER"],
  OUT_FOR_DELIVERY: ["DELIVERED", "FAILED", "LOST", "DAMAGED", "RETURNED_TO_SENDER"],
  // Courier-driven exception states: manual fallback only toward a confirmed outcome.
  NDR: ["OUT_FOR_DELIVERY", "DELIVERED", "RETURNED_TO_SENDER"],
  RTO_INITIATED: ["RETURNED_TO_SENDER"],
  RTO_IN_TRANSIT: ["RETURNED_TO_SENDER"],
  FAILED: [],
  LOST: [],
  DAMAGED: [],
  RETURNED_TO_SENDER: [],
  RTO_DELIVERED: [],
  CANCELLED: [],
  DELIVERED: [],
};

const labels: Record<string, string> = {
  IN_TRANSIT: "In transit",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  FAILED: "Delivery failed",
  LOST: "Lost in transit",
  DAMAGED: "Damaged in transit",
  RETURNED_TO_SENDER: "Returned to sender",
  NDR: "Delivery attempt failed (NDR)",
  RTO_INITIATED: "Return to origin initiated",
  RTO_IN_TRANSIT: "Returning to origin",
  RTO_DELIVERED: "Returned to origin",
  CANCELLED: "Cancelled",
};

export default function ShipmentProgressForm({
  orderId,
  shipmentId,
  shipmentStatus,
  events,
  disabled = false,
}: Props) {
  const router = useRouter();

  const [status, setStatus] = useState("");
  const [location, setLocation] = useState("");
  const [note, setNote] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const options = transitions[shipmentStatus] ?? [];

  async function submit() {
    setError("");

    if (!status || !options.includes(status)) {
      setError("Choose a valid next shipment status.");
      return;
    }

    if (
      (status === "FAILED" || status === "LOST" || status === "DAMAGED" || status === "RETURNED_TO_SENDER") &&
      !note.trim()
    ) {
      setError("A reason is required for this shipment update.");
      return;
    }

    if (status === "DELIVERED" && !confirmed) {
      setError("Confirm delivery with the courier first.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch(
        `/api/admin/orders/${encodeURIComponent(orderId)}/shipment/events`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            shipmentId,
            status,
            location: location.trim() || undefined,
            note: note.trim() || undefined,
            confirmedByCourier: status === "DELIVERED" ? confirmed : undefined,
          }),
        },
      );

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        setError(data?.error || "Unable to update shipment.");
        return;
      }

      setStatus("");
      setLocation("");
      setNote("");
      setConfirmed(false);
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-5 border-t border-[#B99A68]/20 pt-5">
      <h3 className="font-display text-xl text-[#E8D8BD]">
        Courier updates
      </h3>

      {events.length > 0 ? (
        <ol className="mt-4 space-y-4">
          {events.map((event, index) => (
            <li key={`${event.status}-${event.occurredAt}-${index}`} className="border-l border-[#B99A68]/40 pl-4">
              <p className="text-sm text-[#E8D8BD]">
                {event.status.replaceAll("_", " ")}
              </p>
              {event.location && (
                <p className="mt-1 text-xs text-[#D9BD8D]">
                  {event.location}
                </p>
              )}
              {event.note && (
                <p className="mt-1 text-xs text-[#A7A198]">
                  {event.note}
                </p>
              )}
              <p className="mt-1 text-xs text-[#777168]">
                {new Intl.DateTimeFormat("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                }).format(new Date(event.occurredAt))}
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-3 text-xs text-[#777168]">
          No courier updates recorded yet.
        </p>
      )}

      {!disabled && options.length > 0 && (
        <div className="mt-6 space-y-4">
          <h4 className="text-sm text-[#E8D8BD]">Record next update</h4>

          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="w-full border border-[#B99A68]/30 bg-[#090909] px-3 py-3 text-sm text-[#E8D8BD] outline-none"
          >
            <option value="">Select shipment status</option>
            {options.map((option) => (
              <option key={option} value={option}>
                {labels[option] ?? option}
              </option>
            ))}
          </select>

          <input
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            maxLength={120}
            placeholder="Current location (optional)"
            className="w-full border border-[#B99A68]/30 bg-[#090909] px-3 py-3 text-sm text-[#E8D8BD] outline-none"
          />

          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Courier note or reason"
            className="w-full border border-[#B99A68]/30 bg-[#090909] px-3 py-3 text-sm text-[#E8D8BD] outline-none"
          />

          {status === "DELIVERED" && (
            <label className="flex gap-3 text-xs text-[#D9BD8D]">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              I confirm delivery with the courier.
            </label>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={saving || !status}
            onClick={submit}
            className="w-full bg-[#D9BD8D] px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-black transition hover:bg-[#E8D8BD] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? "Saving update..." : "Save courier update"}
          </button>
        </div>
      )}

      {options.length === 0 && (
        <p className="mt-4 text-xs text-[#777168]">
          No further status updates are available for this shipment.
        </p>
      )}
    </div>
  );
}
