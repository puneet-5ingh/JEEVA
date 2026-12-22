"use client";

import { useEffect, useState } from "react";

type Result =
  | { serviceable: false; pincode: string; message: string }
  | { serviceable: true; pincode: string; place: string | null; codAvailable: boolean; earliest: string; latest: string; shippingPrice: number; freeAbove: number | null };

const STORAGE_KEY = "jeeva-delivery-pin";
const day = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

/** Product page: check delivery date and Cash on Delivery for a PIN code before adding to the bag. */
export default function DeliveryCheck() {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  async function check(value: string) {
    if (!/^[1-9][0-9]{5}$/.test(value)) { setError("Enter a valid 6-digit PIN code."); setResult(null); return; }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/delivery/check?pincode=${value}`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Could not check delivery right now.");
      setResult(data as Result);
      try { window.localStorage.setItem(STORAGE_KEY, value); } catch { /* storage unavailable */ }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check delivery right now.");
      setResult(null);
    } finally {
      setBusy(false);
    }
  }

  // Remember the shopper's PIN on this device, like large marketplaces do.
  useEffect(() => {
    let saved = "";
    try { saved = window.localStorage.getItem(STORAGE_KEY) ?? ""; } catch { /* storage unavailable */ }
    if (/^[1-9][0-9]{5}$/.test(saved)) { setPin(saved); void check(saved); }
  }, []);

  return (
    <section aria-label="Check delivery" className="mt-6 border border-neutral-200 bg-white p-4">
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-900">Delivery</p>
      <form onSubmit={(event) => { event.preventDefault(); void check(pin); }} className="mt-3 flex items-stretch border border-neutral-300 focus-within:border-[#9a7b46]">
        <label htmlFor="delivery-pin" className="sr-only">PIN code</label>
        <input id="delivery-pin" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Enter PIN code" className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm tracking-[0.12em] outline-none" />
        <button type="submit" disabled={busy || pin.length !== 6} className="border-l border-neutral-300 px-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#8a6b34] transition hover:bg-[#fbf6ec] disabled:opacity-40">{busy ? "Checking…" : "Check"}</button>
      </form>
      {error && <p role="alert" className="mt-2 text-xs text-red-700">{error}</p>}
      {result && (
        <div role="status" className="mt-3 space-y-1.5 text-xs leading-5">
          {result.serviceable ? (
            <>
              <p className="text-neutral-900"><span className="text-emerald-700">✓</span> Delivery by <strong>{day(result.earliest)}{result.latest !== result.earliest ? ` – ${day(result.latest)}` : ""}</strong>{result.place ? ` to ${result.place}` : ""}</p>
              <p className={result.codAvailable ? "text-neutral-700" : "text-amber-800"}>{result.codAvailable ? "✓ Cash on Delivery available" : "Cash on Delivery not available here; pay online"}</p>
              <p className="text-neutral-500">{result.freeAbove !== null ? `Free delivery on orders over ${inr(result.freeAbove)}, otherwise ${inr(result.shippingPrice)}` : `Delivery ${inr(result.shippingPrice)}`}</p>
            </>
          ) : (
            <p className="text-amber-800">{result.message} Try a nearby PIN code, or contact JEEVA support.</p>
          )}
        </div>
      )}
    </section>
  );
}
