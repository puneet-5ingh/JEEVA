"use client";

import { useEffect, useState } from "react";

type Result =
  | { serviceable: false; pincode: string; message: string }
  | { serviceable: true; pincode: string; place: string | null; codAvailable: boolean; earliest: string; latest: string; shippingPrice: number; freeAbove: number | null };

const STORAGE_KEY = "jeeva-delivery-pin";
const day = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short" }).format(new Date(iso));
const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

export type DeliveryEstimate = { earliest: string; latest: string; shippingPrice: number; freeAbove: number | null };

/**
 * Product page delivery box. Before a PIN code is entered it shows the usual delivery charge and an
 * estimated delivery window (default delivery option); the PIN check then confirms the exact area.
 */
export default function DeliveryCheck({ estimate = null, itemPrice = null, productId = null }: { estimate?: DeliveryEstimate | null; itemPrice?: number | null; productId?: string | null }) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  async function check(value: string) {
    if (!/^[1-9][0-9]{5}$/.test(value)) { setError("Enter a valid 6-digit PIN code."); setResult(null); return; }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/delivery/check?pincode=${value}${productId ? `&productId=${encodeURIComponent(productId)}` : ""}`, { cache: "no-store" });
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
    <section aria-label="Check delivery" className="mt-6 rounded-[16px] border border-black/[0.08] bg-white p-4 sm:p-5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-neutral-900">Delivery</p>
      {estimate && !result && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="flex items-center gap-2.5 rounded-lg bg-[#F7F7F7] px-3 py-2.5">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0 text-[#6E6E6E]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h11v9H3V6Zm11 3h4l3 3v3h-7V9ZM7 18a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Zm10 0a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z" /></svg>
            <span className="min-w-0">
              <span className="block text-[9px] uppercase tracking-[0.16em] text-neutral-500">Delivery</span>
              <span className="block truncate text-xs font-medium text-neutral-900">
                {estimate.shippingPrice === 0 || (estimate.freeAbove !== null && itemPrice !== null && itemPrice >= estimate.freeAbove) ? "Free delivery" : estimate.freeAbove !== null ? `Free over ${inr(estimate.freeAbove)}` : inr(estimate.shippingPrice)}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2.5 rounded-lg bg-[#F7F7F7] px-3 py-2.5">
            <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 shrink-0 text-[#6E6E6E]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 6h16v14H4V6Zm0 4h16M8 3v4m8-4v4" /></svg>
            <span className="min-w-0">
              <span className="block text-[9px] uppercase tracking-[0.16em] text-neutral-500">Expected delivery</span>
              <span className="block truncate text-xs font-medium text-neutral-900">{day(estimate.earliest)}{estimate.latest !== estimate.earliest ? ` – ${day(estimate.latest)}` : ""}</span>
            </span>
          </div>
        </div>
      )}
      <form onSubmit={(event) => { event.preventDefault(); void check(pin); }} className="mt-3 flex items-stretch overflow-hidden rounded-full border border-neutral-300 focus-within:border-[#0A0A0A]">
        <label htmlFor="delivery-pin" className="sr-only">PIN code</label>
        <input id="delivery-pin" inputMode="numeric" autoComplete="postal-code" maxLength={6} value={pin} onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="Enter PIN code" className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-sm tracking-[0.12em] outline-none" />
        <button type="submit" disabled={busy || pin.length !== 6} className="bg-[#0A0A0A] px-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-[#333333] disabled:opacity-40">{busy ? "Checking…" : "Check"}</button>
      </form>
      {error && <p role="alert" className="mt-2 text-xs text-alert">{error}</p>}
      {result && (
        <div role="status" className="mt-3 space-y-1.5 text-xs leading-5">
          {result.serviceable ? (
            <>
              <p className="text-neutral-900"><span className="text-ok">✓</span> Delivery by <strong>{day(result.earliest)}{result.latest !== result.earliest ? ` – ${day(result.latest)}` : ""}</strong>{result.place ? ` to ${result.place}` : ""}</p>
              <p className={result.codAvailable ? "text-neutral-700" : "text-warn"}>{result.codAvailable ? "✓ Cash on Delivery available" : "Cash on Delivery not available here; pay online"}</p>
              <p className="text-neutral-500">{result.shippingPrice === 0 ? "Free delivery" : result.freeAbove !== null ? `Free delivery on orders over ${inr(result.freeAbove)}, otherwise ${inr(result.shippingPrice)}` : `Delivery ${inr(result.shippingPrice)}`}</p>
            </>
          ) : (
            <p className="text-warn">{result.message} Try a nearby PIN code, or contact JEEVA support.</p>
          )}
        </div>
      )}
    </section>
  );
}
