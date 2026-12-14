"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  orderId: string;
  shipmentId: string;
  shipmentStatus: string;
  bookingState: string | null;
  trackingNumber: string | null;
  courier: string | null;
  labelUrl: string | null;
  manifestUrl: string | null;
  lastProviderError: string | null;
  providerStatus: string | null;
  pickupScheduledAt: string | null;
  ndrReason: string | null;
  ndrAttempts: number;
  /** Order is in a state where booking is allowed. */
  canBook: boolean;
  shiprocketConfigured: boolean;
  defaultWeightGrams: number;
};

const STATE_LABEL: Record<string, string> = {
  ORDER_PENDING: "Creating Shiprocket order…",
  ORDER_CREATED: "Shiprocket order created (AWB pending)",
  AWB_ASSIGNED: "AWB assigned (pickup pending)",
  PICKUP_REQUESTED: "Pickup requested",
  MANIFESTED: "Manifest generated",
  UNCERTAIN: "Provider did not respond. Reconcile to continue.",
  FAILED: "Booking failed",
  CANCELLED: "Booking cancelled",
};

const input = "w-full border border-[#B99A68]/30 bg-[#090909] px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#D9BD8D]";
const btn = "border border-[#B99A68]/50 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#E8D8BD] transition hover:bg-[#B99A68]/15 disabled:cursor-not-allowed disabled:opacity-40";
const primary = "bg-[#D9BD8D] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#090909] transition hover:bg-[#E8D8BD] disabled:cursor-not-allowed disabled:opacity-40";

export default function CourierBookingPanel(props: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [weight, setWeight] = useState(String(props.defaultWeightGrams));
  const [dims, setDims] = useState({ l: "", b: "", h: "" });
  const [cancelReason, setCancelReason] = useState("");
  const [ndr, setNdr] = useState({ action: "re-attempt" as "re-attempt" | "return", comment: "", phone: "", address1: "" });

  const state = props.bookingState;
  const preBooking = props.shipmentStatus === "CREATED";
  const bookable = props.shiprocketConfigured && props.canBook && preBooking && state !== "CANCELLED" &&
    state !== "PICKUP_REQUESTED" && state !== "MANIFESTED" && !(state === null && props.trackingNumber);
  const resumable = state === "ORDER_PENDING" || state === "UNCERTAIN" || state === "ORDER_CREATED" || state === "AWB_ASSIGNED" || state === "FAILED";
  const cancellable = preBooking && Boolean(state) && state !== "CANCELLED" && state !== "FAILED";

  async function call(action: string, extra: Record<string, unknown> = {}) {
    setBusy(action);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/orders/${encodeURIComponent(props.orderId)}/shipment/courier`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, shipmentId: props.shipmentId, ...extra }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string; url?: string };
      const ok = response.ok && data.ok !== false;
      setMessage({ ok, text: data.message || data.error || (ok ? "Done." : "Request failed.") });
      if (ok && data.url) window.open(data.url, "_blank", "noopener,noreferrer");
      router.refresh();
    } catch {
      setMessage({ ok: false, text: "Network error. Nothing was changed on this screen. Refresh to see the latest state." });
    } finally {
      setBusy(null);
    }
  }

  function book() {
    const extra: Record<string, unknown> = {};
    const w = Number(weight);
    if (Number.isInteger(w) && w > 0) extra.weightGrams = w;
    for (const [key, value] of [["lengthCm", dims.l], ["breadthCm", dims.b], ["heightCm", dims.h]] as const) {
      const n = Number(value);
      if (value && Number.isInteger(n) && n > 0) extra[key] = n;
    }
    void call("book", extra);
  }

  return (
    <div className="mt-4 border border-[#B99A68]/20 bg-[#0d0d0d] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] uppercase tracking-[0.18em] text-[#B99A68]">Shiprocket</p>
        <span className="text-xs text-[#A7A198]">
          {state ? STATE_LABEL[state] ?? state : props.trackingNumber ? "Dispatched manually" : "Not booked"}
        </span>
      </div>

      {!props.shiprocketConfigured && (
        <p className="mt-3 text-xs text-amber-300">
          Shiprocket is not configured. Add SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD (API user) to enable automated booking. Manual dispatch is still available.
        </p>
      )}

      {props.lastProviderError && (
        <p className="mt-3 border border-red-400/30 bg-red-950/30 px-3 py-2 text-xs text-red-200">{props.lastProviderError}</p>
      )}

      {(props.trackingNumber || props.providerStatus || props.pickupScheduledAt) && (
        <dl className="mt-3 grid gap-1 text-xs text-[#A7A198] sm:grid-cols-2">
          {props.courier && <div><dt className="inline text-[#777168]">Courier: </dt><dd className="inline text-[#E8D8BD]">{props.courier}</dd></div>}
          {props.trackingNumber && <div><dt className="inline text-[#777168]">AWB: </dt><dd className="inline font-mono text-[#E8D8BD]">{props.trackingNumber}</dd></div>}
          {props.providerStatus && <div><dt className="inline text-[#777168]">Courier status: </dt><dd className="inline">{props.providerStatus}</dd></div>}
          {props.pickupScheduledAt && (
            <div><dt className="inline text-[#777168]">Pickup: </dt><dd className="inline">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium" }).format(new Date(props.pickupScheduledAt))}</dd></div>
          )}
        </dl>
      )}

      {bookable && (state === null || state === "FAILED") && (
        <div className="mt-4 grid gap-2 sm:grid-cols-4">
          <label className="text-[10px] uppercase tracking-wider text-[#777168]">
            Weight (g)
            <input className={input} inputMode="numeric" value={weight} onChange={(e) => setWeight(e.target.value.replace(/\D/g, ""))} />
          </label>
          {(["l", "b", "h"] as const).map((key) => (
            <label key={key} className="text-[10px] uppercase tracking-wider text-[#777168]">
              {key === "l" ? "Length" : key === "b" ? "Breadth" : "Height"} (cm)
              <input className={input} inputMode="numeric" placeholder="default" value={dims[key]} onChange={(e) => setDims((d) => ({ ...d, [key]: e.target.value.replace(/\D/g, "") }))} />
            </label>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {bookable && (
          <button type="button" className={primary} disabled={busy !== null} onClick={book}>
            {busy === "book" ? "Booking…" : resumable ? "Continue booking" : "Book with Shiprocket"}
          </button>
        )}
        {props.trackingNumber && state && state !== "CANCELLED" && (
          <button type="button" className={btn} disabled={busy !== null} onClick={() => (props.labelUrl ? window.open(props.labelUrl, "_blank", "noopener,noreferrer") : void call("label"))}>
            {busy === "label" ? "Generating…" : "Shipping label"}
          </button>
        )}
        {(state === "PICKUP_REQUESTED" || state === "MANIFESTED") && (
          <button type="button" className={btn} disabled={busy !== null} onClick={() => (props.manifestUrl ? window.open(props.manifestUrl, "_blank", "noopener,noreferrer") : void call("manifest"))}>
            {busy === "manifest" ? "Generating…" : "Manifest"}
          </button>
        )}
        {props.trackingNumber && props.shiprocketConfigured && (
          <button type="button" className={btn} disabled={busy !== null} onClick={() => void call("sync")}>
            {busy === "sync" ? "Syncing…" : "Sync tracking"}
          </button>
        )}
        {state === "CANCELLED" && preBooking && (
          <button type="button" className={btn} disabled={busy !== null} onClick={() => void call("rebook")}>
            Rebook
          </button>
        )}
      </div>

      {cancellable && (
        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-[#B99A68]/15 pt-3">
          <label className="min-w-[220px] flex-1 text-[10px] uppercase tracking-wider text-[#777168]">
            Cancel booking (before pickup)
            <input className={input} placeholder="Reason (min 5 characters)" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
          </label>
          <button
            type="button"
            className={btn}
            disabled={busy !== null || cancelReason.trim().length < 5}
            onClick={() => {
              if (window.confirm("Cancel this Shiprocket booking? The AWB will be released.")) void call("cancel", { reason: cancelReason.trim() });
            }}
          >
            {busy === "cancel" ? "Cancelling…" : "Cancel booking"}
          </button>
        </div>
      )}

      {props.shipmentStatus === "NDR" && (
        <div className="mt-4 border-t border-amber-400/30 pt-3">
          <p className="text-xs text-amber-200">
            Delivery failed{props.ndrAttempts ? ` (attempt ${props.ndrAttempts})` : ""}: {props.ndrReason || "reason not provided"}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <select className={input} value={ndr.action} onChange={(e) => setNdr((n) => ({ ...n, action: e.target.value as "re-attempt" | "return" }))}>
              <option value="re-attempt">Re-attempt delivery</option>
              <option value="return">Return to origin (RTO)</option>
            </select>
            <input className={input} placeholder="Comment for courier (required)" value={ndr.comment} onChange={(e) => setNdr((n) => ({ ...n, comment: e.target.value }))} />
            {ndr.action === "re-attempt" && (
              <>
                <input className={input} placeholder="Updated phone (optional)" value={ndr.phone} onChange={(e) => setNdr((n) => ({ ...n, phone: e.target.value }))} />
                <input className={input} placeholder="Updated address line (optional)" value={ndr.address1} onChange={(e) => setNdr((n) => ({ ...n, address1: e.target.value }))} />
              </>
            )}
          </div>
          <button
            type="button"
            className={`${primary} mt-3`}
            disabled={busy !== null || ndr.comment.trim().length < 3}
            onClick={() =>
              void call("ndr", {
                ndrAction: ndr.action,
                comment: ndr.comment.trim(),
                ...(ndr.action === "re-attempt" && ndr.phone.trim() ? { phone: ndr.phone.trim() } : {}),
                ...(ndr.action === "re-attempt" && ndr.address1.trim() ? { address1: ndr.address1.trim() } : {}),
              })
            }
          >
            {busy === "ndr" ? "Sending…" : "Send NDR action"}
          </button>
        </div>
      )}

      {message && (
        <p role="status" className={`mt-3 text-xs ${message.ok ? "text-emerald-300" : "text-red-300"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
