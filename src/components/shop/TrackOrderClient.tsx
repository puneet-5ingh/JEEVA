"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type TrackingData = {
  orderNumber: string;
  status: string;
  placedAt: string;
  estimatedDeliveryAt: string | null;
  items: {
    title: string;
    quantity: number;
    size: string | null;
    color: string | null;
    lineTotal: number;
  }[];
  payment: {
    method: string;
    status: string;
    amount: number;
    currency: string;
  } | null;
  shipments: {
    courier: string | null;
    trackingNumber: string | null;
    trackingUrl: string | null;
    status: string;
    estimatedDeliveryAt: string | null;
    shippedAt: string | null;
    deliveredAt: string | null;
    items: {
      title: string;
      quantity: number;
      size: string | null;
      color: string | null;
    }[];
    events: {
      status: string;
      location: string | null;
      note: string | null;
      occurredAt: string;
    }[];
  }[];
  history: {
    status: string;
    note: string | null;
    createdAt: string;
  }[];
};

type ApiResponse = {
  ok: boolean;
  error?: string;
  order?: TrackingData;
};

const statusLabels: Record<string, string> = {
  ORDER_PLACED: "Order placed",
  PENDING_CONFIRMATION: "Awaiting confirmation",
  CONFIRMED: "Order confirmed",
  PROCESSING: "Processing",
  PACKING: "Being packed",
  SHIPPED: "Shipped",
  OUT_FOR_DELIVERY: "Out for delivery",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  RETURN_REQUESTED: "Return requested",
  RETURNED: "Returned",
  REFUNDED: "Refunded",
};

function label(value: string) {
  return statusLabels[value] ??
    value.toLowerCase().replaceAll("_", " ");
}

function date(value: string | null) {
  if (!value) return "To be updated";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "To be updated";

  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(parsed);
}

function dateTime(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}

function money(value: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

function safeTrackingUrl(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export default function TrackOrderClient({ token }: { token: string }) {
  const [order, setOrder] = useState<TrackingData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    async function loadOrder() {
      if (!token) {
        setError("This tracking link is missing its secure token.");
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(
          `/api/orders/track?token=${encodeURIComponent(token)}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
          },
        );

        const data = (await response.json()) as ApiResponse;

        if (!response.ok || !data.ok || !data.order) {
          setError(data.error ?? "Unable to find this order.");
          return;
        }

        setOrder(data.order);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError("Unable to load tracking details. Please try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadOrder();
    return () => controller.abort();
  }, [token]);

  const trackingUrl = safeTrackingUrl(order?.shipment?.trackingUrl ?? null);

  return (
    <main className="min-h-screen bg-ivory px-5 py-14 text-onyx sm:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="text-center">
          <Link
            href="/"
            className="font-serif text-4xl tracking-[0.16em]"
          >
            JEEVA
          </Link>
          <p className="mt-3 text-[10px] uppercase tracking-[0.32em] text-onyx/55">
            Order tracking
          </p>
        </div>

        {loading ? (
          <div className="mt-16 border-y border-onyx/15 py-16 text-center">
            <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-onyx/20 border-t-onyx" />
            <p className="mt-5 text-sm text-onyx/60">
              Retrieving your order details...
            </p>
          </div>
        ) : error ? (
          <section className="mt-16 border-y border-onyx/15 py-14 text-center">
            <p className="font-serif text-3xl">Tracking unavailable</p>
            <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-onyx/65">
              {error}
            </p>
            <Link
              href="/"
              className="mt-8 inline-flex border border-onyx px-7 py-4 text-xs uppercase tracking-[0.2em] transition hover:border-gold hover:text-gold"
            >
              Return to JEEVA
            </Link>
          </section>
        ) : order ? (
          <>
            <section className="mt-12 border-y border-onyx/15 py-8">
              <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.25em] text-onyx/50">
                    Order number
                  </p>
                  <h1 className="mt-2 font-serif text-3xl">
                    {order.orderNumber}
                  </h1>
                </div>
                <div className="sm:text-right">
                  <p className="text-[10px] uppercase tracking-[0.25em] text-onyx/50">
                    Current status
                  </p>
                  <p className="mt-2 text-sm font-medium uppercase tracking-wider">
                    {label(order.status)}
                  </p>
                </div>
              </div>

              <div className="mt-8 grid gap-5 border-t border-onyx/10 pt-6 sm:grid-cols-2">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-onyx/50">
                    Order date
                  </p>
                  <p className="mt-2 text-sm">{date(order.placedAt)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-onyx/50">
                    Estimated delivery
                  </p>
                  <p className="mt-2 text-sm">
                    {date(order.shipments.reduce<string | null>((latest, shipment) => {
                      if (!shipment.estimatedDeliveryAt) return latest;
                      if (!latest || new Date(shipment.estimatedDeliveryAt) > new Date(latest)) return shipment.estimatedDeliveryAt;
                      return latest;
                    }, null) ?? order.estimatedDeliveryAt)}
                  </p>
                </div>
              </div>
            </section>

            <section className="mt-12">
              <h2 className="font-serif text-2xl">Order journey</h2>
              {order.history.length > 0 ? (
                <ol className="mt-7">
                  {order.history.map((event, index) => (
                    <li key={`${event.status}-${event.createdAt}-${index}`} className="relative flex gap-5 pb-8 last:pb-0">
                      <div className="flex w-4 shrink-0 flex-col items-center">
                        <span className="mt-1.5 h-3 w-3 rounded-full border border-gold bg-gold" />
                        {index !== order.history.length - 1 && (
                          <span className="mt-1 w-px flex-1 bg-onyx/15" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{label(event.status)}</p>
                        {event.note && (
                          <p className="mt-1 text-sm leading-6 text-onyx/60">
                            {event.note}
                          </p>
                        )}
                        <p className="mt-2 text-xs text-onyx/45">
                          {dateTime(event.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mt-5 text-sm text-onyx/55">
                  Your order updates will appear here.
                </p>
              )}
            </section>

            <section className="mt-12 border-t border-onyx/15 pt-8">
              <h2 className="font-serif text-2xl">Your items</h2>
              <div className="mt-5 divide-y divide-onyx/10">
                {order.items.map((item, index) => (
                  <div key={`${item.title}-${index}`} className="flex justify-between gap-5 py-5">
                    <div>
                      <p className="text-sm font-medium">{item.title}</p>
                      <p className="mt-1 text-xs text-onyx/55">
                        Qty {item.quantity}
                        {item.size ? ` · Size ${item.size}` : ""}
                        {item.color ? ` · ${item.color}` : ""}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm tabular-nums">
                      {money(item.lineTotal)}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="mt-8 grid gap-8 border-t border-onyx/15 py-8 sm:grid-cols-2">
              <div>
                <h2 className="font-serif text-xl">Payment</h2>
                {order.payment ? (
                  <>
                    <p className="mt-3 text-sm">
                      {order.payment.method.replaceAll("_", " ")}
                    </p>
                    <p className="mt-1 text-xs uppercase tracking-wider text-onyx/55">
                      {order.payment.status.replaceAll("_", " ")}
                    </p>
                    <p className="mt-3 text-sm font-medium">
                      {money(order.payment.amount, order.payment.currency)}
                    </p>
                  </>
                ) : (
                  <p className="mt-3 text-sm text-onyx/55">
                    Payment details are not available yet.
                  </p>
                )}
              </div>

              <div>
                <h2 className="font-serif text-xl">Parcels & tracking</h2>
                {order.shipments.length > 0 ? (
                  <div className="mt-4 space-y-6">
                    {order.shipments.map((shipment, shipmentIndex) => {
                      const trackingUrl = safeTrackingUrl(shipment.trackingUrl);
                      return (
                        <article key={shipmentIndex} className="border-t border-onyx/10 pt-4 first:border-0 first:pt-0">
                          <div className="flex items-center justify-between gap-3">
                            <p className="text-sm font-medium">Parcel {shipmentIndex + 1}</p>
                            <span className="text-[10px] uppercase tracking-wider text-onyx/60">{label(shipment.status)}</span>
                          </div>
                          <p className="mt-2 text-sm">{shipment.courier ?? "Courier details pending"}</p>
                          {shipment.trackingNumber && (
                            <p className="mt-1 text-xs text-onyx/60">Tracking number: {shipment.trackingNumber}</p>
                          )}
                          {shipment.estimatedDeliveryAt && (
                            <p className="mt-1 text-xs text-onyx/60">Estimated delivery: {date(shipment.estimatedDeliveryAt)}</p>
                          )}
                          {shipment.items.length > 0 && (
                            <ul className="mt-3 space-y-1 text-xs text-onyx/60">
                              {shipment.items.map((item, itemIndex) => (
                                <li key={itemIndex}>{item.title} × {item.quantity}{item.size ? ` · ${item.size}` : ""}{item.color ? ` · ${item.color}` : ""}</li>
                              ))}
                            </ul>
                          )}
                          {trackingUrl && (
                            <a href={trackingUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex text-xs uppercase tracking-[0.16em] underline underline-offset-4 hover:text-gold">
                              Track with courier
                            </a>
                          )}
                          {shipment.events.length > 0 && (
                            <ol className="mt-5 space-y-4 border-t border-onyx/10 pt-4">
                              {shipment.events.map((event, index) => (
                                <li key={`${event.status}-${event.occurredAt}-${index}`} className="flex gap-3">
                                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border border-gold bg-gold" />
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium">{label(event.status)}</p>
                                    {event.location && <p className="mt-1 text-xs text-onyx/60">{event.location}</p>}
                                    {event.note && <p className="mt-1 text-xs leading-5 text-onyx/60">{event.note}</p>}
                                    <p className="mt-1 text-xs text-onyx/40">{dateTime(event.occurredAt)}</p>
                                  </div>
                                </li>
                              ))}
                            </ol>
                          )}
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-onyx/55">Courier and parcel details will appear after dispatch.</p>
                )}
              </div>
            </section>

            <div className="border-t border-onyx/15 pt-7 text-center">
              <p className="text-xs leading-6 text-onyx/55">
                Thank you for choosing JEEVA. We will keep your order journey updated.
              </p>
              <Link
                href="/"
                className="mt-6 inline-flex border border-onyx px-8 py-4 text-xs uppercase tracking-[0.2em] transition hover:border-gold hover:text-gold"
              >
                Continue shopping
              </Link>
            </div>
          </>
        ) : null}
      </div>
    </main>
  );
}

