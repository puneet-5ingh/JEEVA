"use client";

import { useCallback, useEffect, useState } from "react";

type ItemRow = { titleSnapshot: string; skuSnapshot: string; sizeSnapshot: string | null; colorSnapshot: string | null; quantity: number };
type SubOrder = {
  id: string;
  status: string;
  createdAt: string;
  acceptedAt: string | null;
  packedAt: string | null;
  readyAt: string | null;
  cancelledAt: string | null;
  cancellationRequestedAt: string | null;
  cancellationReason: string | null;
  orderNumber: string;
  placedAt: string;
  orderStatus: string;
  shipTo: { name: string; city: string; state: string; pincode: string };
  items: ItemRow[];
};
type Payload = { counts: Record<string, number>; subOrders: SubOrder[] };
type Action = "accept" | "packed" | "ready" | "request_cancel";

const TABS = [
  { key: "ALL", label: "All" },
  { key: "NEW", label: "New" },
  { key: "ACCEPTED", label: "Accepted" },
  { key: "PACKED", label: "Packed" },
  { key: "READY_TO_SHIP", label: "Ready to ship" },
  { key: "CANCELLED", label: "Cancelled" },
];
const STATUS_LABEL: Record<string, string> = {
  NEW: "New order",
  ACCEPTED: "Accepted",
  PACKED: "Packed",
  READY_TO_SHIP: "Ready to ship",
  CANCELLED: "Cancelled",
};
const NEXT: Record<string, { action: "accept" | "packed" | "ready"; label: string }> = {
  NEW: { action: "accept", label: "Accept order" },
  ACCEPTED: { action: "packed", label: "Mark as packed" },
  PACKED: { action: "ready", label: "Mark ready to ship" },
};

const panel = "border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5";
const button = "border border-[#0A0A0A]/50 px-3 py-1.5 text-xs text-[#0A0A0A] hover:bg-[#0A0A0A]/10 disabled:opacity-40";
const primary = "bg-[#0A0A0A] px-3 py-1.5 text-xs font-semibold text-[#FFFFFF] hover:bg-[#0A0A0A] disabled:opacity-40";
const input = "w-full border border-black/15 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const dateTime = (value: string | null) =>
  value ? new Date(value).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

export default function SellerFulfilmentClient() {
  const [tab, setTab] = useState("ALL");
  const [highlight, setHighlight] = useState<string | null>(null);
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cancelOpenId, setCancelOpenId] = useState<string | null>(null);
  const [cancelDraft, setCancelDraft] = useState("");
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("order");
    if (fromUrl) setHighlight(fromUrl);
  }, []);

  useEffect(() => {
    if (!highlight || !data) return;
    document.getElementById(`order-${highlight}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [highlight, data]);

  const load = useCallback(async (status: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const response = await fetch(`/api/seller/fulfilment?status=${status}`, { cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Orders could not be loaded.");
      setData(body as Payload);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Orders could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(tab);
  }, [tab, load]);

  async function act(id: string, action: Action, reason?: string) {
    setBusyId(id);
    setNotice(null);
    try {
      const response = await fetch(`/api/seller/fulfilment/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Could not update this order.");
      setNotice({ tone: "ok", text: body.message || "Order updated." });
      setCancelOpenId(null);
      setCancelDraft("");
      await load(tab);
    } catch (error) {
      setNotice({ tone: "error", text: error instanceof Error ? error.message : "Could not update this order." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className={`${panel} space-y-5`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#0A0A0A]">Fulfilment</p>
          <h2 className="mt-1 text-lg font-semibold text-[#0A0A0A]">Your orders to pack</h2>
          <p className="mt-1 text-xs text-[#5C5C5C]">Accept, pack and mark ready. Cancellation is a request; the store owner decides.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((item) => {
          const count = item.key === "ALL" ? Object.values(data?.counts ?? {}).reduce((sum, n) => sum + n, 0) : data?.counts[item.key] ?? 0;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`border px-3 py-1.5 text-xs ${active ? "border-[#0A0A0A] bg-[#0A0A0A]/15 text-[#0A0A0A]" : "border-black/10 text-[#5C5C5C] hover:text-[#0A0A0A]"}`}
            >
              {item.label} <span className="ml-1 text-[#0A0A0A]">{count}</span>
            </button>
          );
        })}
      </div>

      {notice && (
        <p className={`text-sm ${notice.tone === "ok" ? "text-[#0A0A0A]" : "text-red-800"}`} role="status">{notice.text}</p>
      )}

      {loading && <p className="text-sm text-[#5C5C5C]">Loading orders...</p>}
      {!loading && loadError && <p className="text-sm text-red-800">{loadError}</p>}
      {!loading && !loadError && data && data.subOrders.length === 0 && (
        <p className="text-sm text-[#5C5C5C]">No orders in this view yet.</p>
      )}

      {!loading && !loadError && data && data.subOrders.length > 0 && (
        <ul className="space-y-4">
          {data.subOrders.map((order) => {
            const next = NEXT[order.status];
            const canRequestCancel = (order.status === "NEW" || order.status === "ACCEPTED") && !order.cancellationRequestedAt;
            const busy = busyId === order.id;
            return (
              <li
                key={order.id}
                id={`order-${order.orderNumber}`}
                onClick={() => setHighlight(order.orderNumber)}
                className={`border p-4 transition duration-300 ${highlight === order.orderNumber ? "border-[#0A0A0A] bg-[#F5F5F5]" : "border-black/10 bg-[#EFEFEF]"}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0A0A0A]">Order {order.orderNumber}</p>
                    <p className="mt-0.5 text-xs text-[#5C5C5C]">
                      Placed {dateTime(order.placedAt)}
                      {order.shipTo.name && <> · {order.shipTo.name}</>}
                      {(order.shipTo.city || order.shipTo.state) && <> · {[order.shipTo.city, order.shipTo.state].filter(Boolean).join(", ")}</>}
                      {order.shipTo.pincode && <> {order.shipTo.pincode}</>}
                    </p>
                  </div>
                  <span className="border border-[#0A0A0A]/40 px-2 py-1 text-[11px] text-[#0A0A0A]">
                    {order.status === "READY_TO_SHIP" && order.orderStatus === "DELIVERED" ? "Delivered" : order.status === "READY_TO_SHIP" && order.orderStatus === "SHIPPED" ? "Picked up by courier" : order.status === "READY_TO_SHIP" && order.orderStatus === "RETURNED" ? "Returned" : (STATUS_LABEL[order.status] ?? order.status)}
                  </span>
                </div>

                <ul className="mt-3 divide-y divide-black/5 text-sm">
                  {order.items.map((item, index) => (
                    <li key={`${item.skuSnapshot}-${index}`} className="flex justify-between gap-3 py-2 text-[#0A0A0A]">
                      <span>
                        {item.titleSnapshot}
                        <span className="ml-2 text-xs text-[#5C5C5C]">
                          {[item.sizeSnapshot, item.colorSnapshot, item.skuSnapshot].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="text-[#0A0A0A]">x {item.quantity}</span>
                    </li>
                  ))}
                </ul>

                <p className="mt-2 text-xs text-[#5C5C5C]">
                  {order.acceptedAt && <>Accepted {dateTime(order.acceptedAt)} · </>}
                  {order.packedAt && <>Packed {dateTime(order.packedAt)} · </>}
                  {order.readyAt && <>Ready {dateTime(order.readyAt)}</>}
                  {order.cancelledAt && <>Cancelled {dateTime(order.cancelledAt)}</>}
                </p>

                {order.cancellationRequestedAt && (
                  <p className="mt-2 border border-[#0A0A0A]/30 bg-[#0A0A0A]/10 px-3 py-2 text-xs text-[#0A0A0A]">
                    Cancellation requested {dateTime(order.cancellationRequestedAt)}: {order.cancellationReason}. The store owner will review it.
                  </p>
                )}

                {order.status !== "CANCELLED" && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    <a href={`/api/seller/labels/${order.id}`} target="_blank" rel="noopener noreferrer" className={button}>Download label</a>
                  </div>
                )}
                {(next || canRequestCancel) && (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      {next && (
                        <button type="button" className={primary} disabled={busy} onClick={() => act(order.id, next.action)}>
                          {busy ? "Saving..." : next.label}
                        </button>
                      )}
                      {canRequestCancel && (
                        <button
                          type="button"
                          className={button}
                          disabled={busy}
                          onClick={() => {
                            setCancelOpenId(cancelOpenId === order.id ? null : order.id);
                            setCancelDraft("");
                          }}
                        >
                          Request cancellation
                        </button>
                      )}
                    </div>

                    {cancelOpenId === order.id && (
                      <div className="space-y-2">
                        <input
                          className={input}
                          value={cancelDraft}
                          maxLength={300}
                          placeholder="Reason, for example: item out of stock"
                          onChange={(event) => setCancelDraft(event.target.value)}
                        />
                        <button
                          type="button"
                          className={primary}
                          disabled={busy || cancelDraft.trim().length < 3}
                          onClick={() => act(order.id, "request_cancel", cancelDraft.trim())}
                        >
                          Send request to owner
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
