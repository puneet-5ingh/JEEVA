"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

type TrackingData = {
  orderNumber: string;
  status: string;
  placedAt: string;
  estimatedDeliveryAt: string | null;
  items: { title: string; quantity: number; size: string | null; color: string | null; lineTotal: number }[];
  payment: { method: string; status: string; amount: number; currency: string } | null;
  shipments: {
    courier: string | null; trackingNumber: string | null; trackingUrl: string | null;
    status: string; estimatedDeliveryAt: string | null; shippedAt: string | null; deliveredAt: string | null;
    items: { title: string; quantity: number; size: string | null; color: string | null }[];
    events: { status: string; location: string | null; note: string | null; occurredAt: string }[];
  }[];
  history: { status: string; note: string | null; createdAt: string }[];
};

type ApiResponse = { ok: boolean; error?: string; order?: TrackingData };

const stages = ["ORDER_PLACED", "CONFIRMED", "PROCESSING", "PACKING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"];
const statusLabels: Record<string, string> = {
  ORDER_PLACED: "Order placed", PENDING_CONFIRMATION: "Awaiting confirmation",
  CONFIRMED: "Confirmed", PROCESSING: "Processing", PACKING: "Packed",
  SHIPPED: "Shipped", OUT_FOR_DELIVERY: "Out for delivery", DELIVERED: "Delivered",
  PAYMENT_PENDING: "Payment pending", ON_HOLD: "Under review", EXCEPTION: "Under review",
  PARTIALLY_FULFILLED: "Partly packed", FULFILLED: "Packed",
  CANCELLED: "Cancelled", RETURN_REQUESTED: "Return requested", RETURNED: "Returned", REFUNDED: "Refunded",
  PICKED_UP: "Picked up", IN_TRANSIT: "In transit", NDR: "Delivery attempt unsuccessful",
  RTO_INITIATED: "Being returned", RTO_IN_TRANSIT: "Being returned", RTO_DELIVERED: "Returned",
  RETURNED_TO_SENDER: "Returned", FAILED: "Delivery issue", CREATED: "Preparing",
};
const label = (value: string) => statusLabels[value] ?? value.toLowerCase().replaceAll("_", " ");

function formatDate(value: string | null | undefined) {
  if (!value) return "Not available yet";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Not available yet" : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
}
function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(date);
}
function money(value: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
}
function safeTrackingUrl(value: string | null) {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol === "https:" ? url.toString() : null; } catch { return null; }
}
function deliveryDate(order: TrackingData) {
  const dates = order.shipments.map((s) => s.estimatedDeliveryAt).filter((v): v is string => Boolean(v));
  if (dates.length) return dates.sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
  return order.estimatedDeliveryAt;
}
function progressIndex(status: string) {
  if (status === "PENDING_CONFIRMATION") return 0;
  return stages.indexOf(status);
}

export default function TrackOrderClient({ token }: { token: string }) {
  const [order, setOrder] = useState<TrackingData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const loadOrder = useCallback(async (signal?: AbortSignal, manual = false) => {
    if (!token) { setError("This tracking link is missing its secure token."); setLoading(false); return; }
    if (manual) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/orders/track?token=${encodeURIComponent(token)}`, {
        method: "GET", cache: "no-store", signal,
        headers: { Accept: "application/json" },
      });
      const data = (await response.json()) as ApiResponse;
      if (!response.ok || !data.ok || !data.order) throw new Error(data.error ?? "Unable to find this order.");
      setOrder(data.order);
      setLastUpdated(new Date().toISOString());
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : "Unable to load tracking details. Please try again.");
    } finally {
      if (!signal?.aborted) { setLoading(false); setRefreshing(false); }
    }
  }, [token]);

  useEffect(() => {
    const controller = new AbortController();
    void loadOrder(controller.signal);
    return () => controller.abort();
  }, [loadOrder]);

  const terminal = order?.status === "CANCELLED" || order?.status === "RETURNED" || order?.status === "REFUNDED";
  const currentStage = order ? progressIndex(order.status) : -1;
  const estimated = order ? deliveryDate(order) : null;

  return (
    <main className="min-h-screen bg-ivory px-4 py-10 text-onyx sm:px-8 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <header className="text-center">
          <Link href="/" className="font-serif text-4xl tracking-[0.16em]">JEEVA</Link>
          <p className="mt-3 text-[10px] uppercase tracking-[0.32em] text-onyx/55">Your order, every step of the way</p>
        </header>

        {loading ? (
          <div className="mt-14 animate-pulse space-y-5">
            <div className="h-28 rounded-sm bg-onyx/5" /><div className="h-48 rounded-sm bg-onyx/5" /><div className="h-36 rounded-sm bg-onyx/5" />
            <p className="text-center text-sm text-onyx/55">Retrieving your order details…</p>
          </div>
        ) : error ? (
          <section className="mt-14 border-y border-onyx/15 py-14 text-center">
            <p className="font-serif text-3xl">Tracking unavailable</p>
            <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-onyx/65">{error}</p>
            <button type="button" onClick={() => void loadOrder(undefined, true)} disabled={refreshing} className="mt-7 border border-onyx px-7 py-3 text-xs uppercase tracking-[0.18em] disabled:opacity-50">
              {refreshing ? "Trying again…" : "Try again"}
            </button>
            <div><Link href="/" className="mt-5 inline-block text-xs underline underline-offset-4">Return to JEEVA</Link></div>
          </section>
        ) : order ? (
          <>
            <section className="mt-10 border-y border-onyx/15 py-7">
              <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                <div><p className="text-[10px] uppercase tracking-[0.22em] text-onyx/50">Order number</p><h1 className="mt-2 font-serif text-3xl">{order.orderNumber}</h1><p className="mt-2 text-xs text-onyx/55">Placed {formatDate(order.placedAt)}</p></div>
                <div className="sm:text-right"><p className="text-[10px] uppercase tracking-[0.22em] text-onyx/50">Latest status</p><p className="mt-2 text-sm font-semibold uppercase tracking-wider">{label(order.status)}</p><button type="button" onClick={() => void loadOrder(undefined, true)} disabled={refreshing} className="mt-3 border-b border-onyx/40 pb-1 text-[10px] uppercase tracking-[0.16em] disabled:opacity-50">{refreshing ? "Updating…" : "↻ Refresh tracking"}</button></div>
              </div>
              <div className="mt-7 grid gap-4 border-t border-onyx/10 pt-6 sm:grid-cols-3">
                <div><p className="text-[10px] uppercase tracking-[0.18em] text-onyx/50">Estimated delivery</p><p className="mt-2 text-sm font-medium">{formatDate(estimated)}</p></div>
                <div><p className="text-[10px] uppercase tracking-[0.18em] text-onyx/50">Parcels</p><p className="mt-2 text-sm font-medium">{order.shipments.length || "Not dispatched yet"}</p></div>
                <div><p className="text-[10px] uppercase tracking-[0.18em] text-onyx/50">Items</p><p className="mt-2 text-sm font-medium">{order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s)</p></div>
              </div>
              {lastUpdated && <p className="mt-5 text-right text-[10px] text-onyx/40">Last checked: {formatDateTime(lastUpdated)}</p>}
            </section>

            <section className="mt-10">
              <div className="flex items-end justify-between gap-4"><h2 className="font-serif text-2xl">Delivery progress</h2><span className="text-[10px] uppercase tracking-wider text-onyx/50">{terminal ? "Special update" : `${Math.max(currentStage + 1, 1)} of ${stages.length} stages`}</span></div>
              {terminal ? <div className="mt-5 border border-onyx/15 p-5 text-sm">{label(order.status)}. {order.history[order.history.length - 1]?.note ?? "Please contact our support team if you need assistance."}</div> : (
                <ol className="mt-6 grid grid-cols-4 gap-2 sm:grid-cols-7">
                  {stages.map((stage, index) => {
                    const complete = currentStage >= index;
                    return <li key={stage} className="min-w-0"><div className={`h-1.5 ${complete ? "bg-gold" : "bg-onyx/10"}`} /><p className={`mt-3 text-[9px] leading-4 sm:text-[10px] ${complete ? "font-semibold text-onyx" : "text-onyx/40"}`}>{label(stage)}</p></li>;
                  })}
                </ol>
              )}
            </section>

            <section className="mt-11">
              <h2 className="font-serif text-2xl">Order activity</h2>
              {order.history.length ? <ol className="mt-6 border-l border-onyx/15 pl-5">
                {order.history.map((event, index) => <li key={`${event.status}-${event.createdAt}-${index}`} className="relative pb-7 last:pb-0"><span className="absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full border border-gold bg-gold" /><p className="text-sm font-medium">{label(event.status)}</p>{event.note && <p className="mt-1 text-sm leading-6 text-onyx/60">{event.note}</p>}<p className="mt-2 text-[11px] text-onyx/45">{formatDateTime(event.createdAt)}</p></li>)}
              </ol> : <p className="mt-4 text-sm text-onyx/55">Order updates will appear here.</p>}
            </section>

            <section className="mt-11 border-t border-onyx/15 pt-8">
              <h2 className="font-serif text-2xl">Your items</h2>
              <div className="mt-4 divide-y divide-onyx/10">{order.items.map((item, index) => <div key={`${item.title}-${index}`} className="flex justify-between gap-5 py-4"><div><p className="text-sm font-medium">{item.title}</p><p className="mt-1 text-xs text-onyx/55">Qty {item.quantity}{item.size ? ` · Size ${item.size}` : ""}{item.color ? ` · ${item.color}` : ""}</p></div><p className="shrink-0 text-sm tabular-nums">{money(item.lineTotal)}</p></div>)}</div>
            </section>

            <section className="mt-8 grid gap-8 border-y border-onyx/15 py-8 sm:grid-cols-2">
              <div><h2 className="font-serif text-xl">Payment summary</h2>{order.payment ? <><p className="mt-3 text-sm">{order.payment.method.replaceAll("_", " ")}</p><p className="mt-1 text-xs uppercase tracking-wider text-onyx/55">{order.payment.status.replaceAll("_", " ")}</p><p className="mt-3 text-sm font-medium">{money(order.payment.amount, order.payment.currency)}</p></> : <p className="mt-3 text-sm text-onyx/55">Payment details are not available yet.</p>}</div>
              <div><h2 className="font-serif text-xl">Need help?</h2><p className="mt-3 text-sm leading-6 text-onyx/60">Keep your order number handy when contacting JEEVA support about this order.</p><Link href="/account" className="mt-4 inline-block text-xs uppercase tracking-[0.16em] underline underline-offset-4">Visit your account</Link></div>
            </section>

            <section className="mt-10">
              <h2 className="font-serif text-2xl">Parcel-wise tracking</h2>
              {order.shipments.length ? <div className="mt-5 space-y-5">{order.shipments.map((shipment, parcelIndex) => {
                const trackingUrl = safeTrackingUrl(shipment.trackingUrl);
                return <article key={parcelIndex} className="border border-onyx/15 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-serif text-xl">Parcel {parcelIndex + 1}</h3><span className="text-[10px] uppercase tracking-wider text-onyx/60">{label(shipment.status)}</span></div>
                  <p className="mt-3 text-sm">{shipment.courier ?? "Courier details pending"}</p>
                  {shipment.trackingNumber && <p className="mt-1 text-xs text-onyx/60">Tracking ID: {shipment.trackingNumber}</p>}
                  {shipment.estimatedDeliveryAt && <p className="mt-1 text-xs text-onyx/60">Estimated delivery: {formatDate(shipment.estimatedDeliveryAt)}</p>}
                  {shipment.deliveredAt && <p className="mt-1 text-xs text-onyx/60">Delivered: {formatDateTime(shipment.deliveredAt)}</p>}
                  <div className="mt-4 border-t border-onyx/10 pt-4"><p className="text-[10px] uppercase tracking-[0.16em] text-onyx/50">Items in this parcel</p><ul className="mt-2 space-y-1 text-xs text-onyx/65">{shipment.items.map((item, i) => <li key={i}>{item.title} × {item.quantity}{item.size ? ` · ${item.size}` : ""}{item.color ? ` · ${item.color}` : ""}</li>)}</ul></div>
                  {trackingUrl && <a href={trackingUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex text-xs uppercase tracking-[0.15em] underline underline-offset-4 hover:text-gold">Open courier tracking ↗</a>}
                  {shipment.events.length > 0 && <ol className="mt-5 space-y-4 border-t border-onyx/10 pt-4">{shipment.events.map((event, i) => <li key={`${event.status}-${event.occurredAt}-${i}`} className="flex gap-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-gold" /><div><p className="text-sm font-medium">{label(event.status)}</p>{event.location && <p className="mt-1 text-xs text-onyx/60">{event.location}</p>}{event.note && <p className="mt-1 text-xs leading-5 text-onyx/60">{event.note}</p>}<p className="mt-1 text-[10px] text-onyx/40">{formatDateTime(event.occurredAt)}</p></div></li>)}</ol>}
                </article>;
              })}</div> : <p className="mt-4 border border-dashed border-onyx/20 p-6 text-sm text-onyx/55">Your parcel and courier details will appear here once the order is dispatched.</p>}
            </section>

            <footer className="mt-12 border-t border-onyx/15 pt-7 text-center"><p className="text-xs leading-6 text-onyx/55">Thank you for choosing JEEVA. We’ll keep your order journey updated.</p><Link href="/" className="mt-6 inline-flex border border-onyx px-8 py-4 text-xs uppercase tracking-[0.2em] transition hover:border-gold hover:text-gold">Continue shopping</Link></footer>
          </>
        ) : null}
      </div>
    </main>
  );
}
