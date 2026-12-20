"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

type Parcel = {
  id: string; orderId: string; orderNumber: string; email: string; orderStatus: string; isDemo: boolean;
  supplier: string; pickup: string; courier: string | null; trackingNumber: string | null; trackingUrl: string | null;
  status: string; bookingState: string | null; eta: string | null; createdAt: string;
  items: { title: string; sku: string; quantity: number }[];
  events: { id: string; status: string; note: string | null; location: string | null; occurredAt: string }[];
};
type Draft = { courier: string; tracking: string; url: string; eta: string; nextStatus: string; location: string; note: string; confirmed: boolean };

const next: Record<string, string[]> = {
  PICKED_UP: ["IN_TRANSIT", "FAILED", "LOST", "DAMAGED"],
  IN_TRANSIT: ["OUT_FOR_DELIVERY", "FAILED", "LOST", "DAMAGED", "RETURNED_TO_SENDER"],
  OUT_FOR_DELIVERY: ["DELIVERED", "FAILED", "LOST", "DAMAGED", "RETURNED_TO_SENDER"],
  NDR: ["OUT_FOR_DELIVERY", "DELIVERED", "RETURNED_TO_SENDER"],
  RTO_INITIATED: ["RETURNED_TO_SENDER"],
  RTO_IN_TRANSIT: ["RETURNED_TO_SENDER"],
};
const PARCEL_STATUSES = ["CREATED", "LOST", "DAMAGED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "NDR", "DELIVERED", "RTO_INITIATED", "RTO_IN_TRANSIT", "RTO_DELIVERED", "RETURNED_TO_SENDER", "FAILED", "CANCELLED"];

const TONE: Record<string, string> = {
  CREATED: "border-stone-500/40 text-stone-300",
  PICKED_UP: "border-sky-500/40 text-sky-200",
  IN_TRANSIT: "border-sky-500/40 text-sky-200",
  OUT_FOR_DELIVERY: "border-violet-500/40 text-violet-200",
  DELIVERED: "border-emerald-600/40 text-emerald-300",
  NDR: "border-amber-500/40 text-amber-200",
  FAILED: "border-red-500/40 text-red-300",
  LOST: "border-red-500/40 text-red-300",
  DAMAGED: "border-red-500/40 text-red-300",
  CANCELLED: "border-red-500/40 text-red-300",
  RTO_INITIATED: "border-amber-500/40 text-amber-200",
  RTO_IN_TRANSIT: "border-amber-500/40 text-amber-200",
  RTO_DELIVERED: "border-amber-500/40 text-amber-200",
  RETURNED_TO_SENDER: "border-amber-500/40 text-amber-200",
};

const when = (v: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(v));
const label = (v: string) => v.replaceAll("_", " ").toLowerCase();
const field = "w-full border border-[#B99A68]/25 bg-[#111111] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";

export default function ShippingOperationsClient({ initial }: { initial: Parcel[] }) {
  const [rows, setRows] = useState(initial);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const visible = useMemo(
    () =>
      rows.filter((r) => {
        const q = query.trim().toLowerCase();
        const match = !q || [r.orderNumber, r.email, r.supplier, r.courier || "", r.trackingNumber || "", r.status].some((x) => x.toLowerCase().includes(q));
        return match && (filter === "ALL" || r.status === filter);
      }),
    [rows, query, filter],
  );
  const counts = PARCEL_STATUSES.map((s) => [s, rows.filter((r) => r.status === s).length] as const);
  const attention = rows.filter((r) => ["NDR", "FAILED", "LOST", "DAMAGED", "RTO_INITIATED", "RTO_IN_TRANSIT"].includes(r.status)).length;
  const inTransit = rows.filter((r) => ["PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"].includes(r.status)).length;

  function d(r: Parcel): Draft {
    return drafts[r.id] || { courier: "", tracking: "", url: "", eta: "", nextStatus: next[r.status]?.[0] || "", location: "", note: "", confirmed: false };
  }
  function set(r: Parcel, patch: Partial<Draft>) {
    setDrafts((c) => ({ ...c, [r.id]: { ...d(r), ...patch } }));
  }

  async function send(r: Parcel, body: Record<string, unknown>, kind: "dispatch" | "event") {
    setBusy(r.id);
    setMessage("");
    try {
      const path = "/api/admin/orders/" + encodeURIComponent(r.orderId) + (kind === "dispatch" ? "/shipment" : "/shipment/events");
      const response = await fetch(path, { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Shipment update failed.");
      setRows((c) => c.map((x) => x.id === r.id ? {
        ...x,
        status: kind === "dispatch" ? "PICKED_UP" : body.status as string,
        courier: kind === "dispatch" ? String(body.courier) : x.courier,
        trackingNumber: kind === "dispatch" ? String(body.trackingNumber) : x.trackingNumber,
        trackingUrl: kind === "dispatch" ? (body.trackingUrl as string || null) : x.trackingUrl,
        eta: kind === "dispatch" ? (body.estimatedDeliveryAt as string || null) : x.eta,
        events: [{ id: Date.now().toString(), status: kind === "dispatch" ? "PICKED_UP" : String(body.status), note: String(body.note || ""), location: String(body.location || ""), occurredAt: new Date().toISOString() }, ...x.events],
      } : x));
      setDrafts((c) => { const n = { ...c }; delete n[r.id]; return n; });
      setMessage(kind === "dispatch" ? "Parcel dispatch saved and customer notification queued." : "Shipment event saved and customer notification queued.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Shipment update failed.");
    } finally {
      setBusy(null);
    }
  }

  function exportCsv() {
    const data = [["Order", "Customer", "Internal supplier", "Pickup origin", "Courier", "AWB", "Status", "ETA"], ...visible.map((r) => [r.orderNumber, r.email, r.supplier, r.pickup, r.courier, r.trackingNumber, r.status, r.eta])];
    const csv = "\uFEFF" + data.map((row) => row.map((v) => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "jeeva-shipments.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="Fulfilment · Operations"
        title="Shipping command centre"
        description="Manage split supplier parcels, courier handover, tracking events and delivery exceptions."
        actions={
          <>
            <Link href="/admin/shipping/pickup-addresses" className="border border-[#B99A68]/40 px-4 py-2.5 text-[11px] uppercase tracking-[0.14em] text-[#E7C990] transition hover:border-[#E7C990]">Pickup addresses</Link>
            <button type="button" onClick={exportCsv} disabled={!visible.length} className="border border-[#B99A68]/40 px-4 py-2.5 text-[11px] uppercase tracking-[0.14em] text-[#E7C990] transition hover:border-[#E7C990] disabled:opacity-40">Export CSV</button>
          </>
        }
      />

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${attention ? "border-amber-500/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
        <span>{attention ? `${attention} parcels failed, have an NDR or are returning to origin` : "No parcel needs attention right now"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · fulfilment</span>
      </section>

      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111111] to-[#111111] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Shipping brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">{rows.length} parcels loaded · {inTransit} on the way · {attention} need attention · {visible.length} showing with the current filter.</p>
      </section>

      <section aria-label="Parcel summary" className="grid gap-3 sm:grid-cols-3">
        <article className="border border-[#B99A68]/20 bg-[#111111] p-5">
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">On the way</p>
          <p className="mt-3 font-display text-3xl tabular-nums text-[#E7C990]">{inTransit}</p>
          <p className="mt-2 text-[11px] text-[#777168]">Picked up, in transit or out for delivery</p>
        </article>
        <article className={`border bg-[#111111] p-5 ${attention ? "border-amber-500/40" : "border-[#B99A68]/20"}`}>
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">Needs attention</p>
          <p className={`mt-3 font-display text-3xl tabular-nums ${attention ? "text-amber-200" : "text-[#E7C990]"}`}>{attention}</p>
          <p className="mt-2 text-[11px] text-[#777168]">Failed, NDR or return-to-origin parcels</p>
        </article>
        <article className="border border-[#B99A68]/20 bg-[#111111] p-5">
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">Loaded</p>
          <p className="mt-3 font-display text-3xl tabular-nums text-[#E7C990]">{rows.length}</p>
          <p className="mt-2 text-[11px] text-[#777168]">Latest 300 parcels</p>
        </article>
      </section>

      <section aria-label="Filter by parcel status" className="mt-6 flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={filter === "ALL"} onClick={() => setFilter("ALL")} className={`border px-3 py-2 text-[10px] uppercase tracking-[0.14em] transition ${filter === "ALL" ? "border-[#E7C990] bg-[#B99A68]/15 text-[#E7C990]" : "border-white/10 text-[#A7A198] hover:border-[#B99A68]/50"}`}>All</button>
        {counts.map(([s, n]) => (
          <button key={s} type="button" aria-pressed={filter === s} onClick={() => setFilter(s)} className={`border px-3 py-2 text-[10px] uppercase tracking-[0.14em] transition ${filter === s ? "border-[#E7C990] bg-[#B99A68]/15 text-[#E7C990]" : "border-white/10 text-[#A7A198] hover:border-[#B99A68]/50"}`}>
            {label(s)} <span className="ml-1 tabular-nums text-[#777168]">{n}</span>
          </button>
        ))}
      </section>

      <section aria-label="Search" className="mt-4">
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search order, email, courier, AWB or supplier" aria-label="Search parcels" className={`${field} bg-[#090909] px-4 py-3`} />
      </section>

      {message && <div role="status" aria-live="polite" className="mt-4 border border-[#B99A68]/30 bg-[#171512] px-4 py-3 text-sm text-[#E8D8BD]">{message}</div>}

      <div className="mt-6 space-y-4">
        {visible.map((r, index) => {
          const x = d(r);
          const canDispatch = r.status === "CREATED" && !r.bookingState && ["PACKING", "SHIPPED"].includes(r.orderStatus) && !r.isDemo;
          const canUpdate = Boolean(next[r.status]?.length) && !r.isDemo && (!r.bookingState || r.bookingState === "CANCELLED");
          return (
            <article key={r.id} className="border border-[#B99A68]/20 bg-[#111111] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums text-xs text-[#777168]">#{index + 1}</span>
                    <Link href={"/admin/orders/" + r.orderId} className="font-medium text-[#E7C990] underline underline-offset-4">{r.orderNumber}</Link>
                    <span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider ${TONE[r.status] ?? "border-stone-500/40 text-stone-300"}`}>{label(r.status)}</span>
                    {r.isDemo && <span className="border border-amber-500/40 px-2 py-0.5 text-[10px] uppercase tracking-wider text-amber-300">Demo · read only</span>}
                  </div>
                  <p className="mt-2 text-xs text-[#8F887E]">{r.email} · Internal supplier: {r.supplier}</p>
                  <p className="mt-1 text-xs text-[#8F887E]">Pickup origin: {r.pickup}</p>
                </div>
                <div className="text-right text-xs">
                  <p className="text-[#E8D8BD]">{r.courier || "Courier not assigned"}</p>
                  <p className="mt-1 tabular-nums text-[#E7C990]">{r.trackingNumber || "AWB pending"}</p>
                  {r.trackingUrl && <a href={r.trackingUrl} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[#D9BD8D] underline underline-offset-4">Open tracking</a>}
                </div>
              </div>

              <div className="mt-5 grid gap-5 border-t border-[#B99A68]/15 pt-5 lg:grid-cols-2">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Parcel items</p>
                  <ul className="mt-2 space-y-1.5">
                    {r.items.map((i, index) => <li key={index} className="text-sm">{i.title} <span className="text-xs text-[#8F887E]">· {i.sku} · Qty {i.quantity}</span></li>)}
                  </ul>
                  <p className="mt-5 text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Recent tracking events</p>
                  <ol className="mt-2 space-y-3">
                    {r.events.map((e) => (
                      <li key={e.id} className="border-l-2 border-[#B99A68]/40 pl-3 text-xs">
                        <p className="text-[#E8D8BD]">{label(e.status)} · <span className="text-[#8F887E]">{when(e.occurredAt)}</span></p>
                        {[e.location, e.note].some(Boolean) && <p className="mt-1 text-[#8F887E]">{[e.location, e.note].filter(Boolean).join(" · ")}</p>}
                      </li>
                    ))}
                    {!r.events.length && <li className="text-xs text-[#777168]">No tracking events yet.</li>}
                  </ol>
                </div>

                <div className="border border-[#B99A68]/15 bg-[#090909] p-4">
                  {canDispatch ? (
                    <>
                      <p className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Dispatch parcel</p>
                      <div className="mt-3 grid gap-2 sm:grid-cols-2">
                        <input value={x.courier} onChange={(e) => set(r, { courier: e.target.value })} placeholder="Courier name" aria-label="Courier name" className={field} />
                        <input value={x.tracking} onChange={(e) => set(r, { tracking: e.target.value })} placeholder="AWB / tracking number" aria-label="AWB or tracking number" className={field} />
                        <input value={x.url} onChange={(e) => set(r, { url: e.target.value })} placeholder="HTTPS tracking URL (optional)" aria-label="Tracking URL" className={`${field} sm:col-span-2`} />
                        <label className="grid gap-1 text-[10px] uppercase tracking-[0.14em] text-[#887B67]">Expected delivery<input type="date" value={x.eta} onChange={(e) => set(r, { eta: e.target.value })} className={`${field} normal-case tracking-normal [color-scheme:dark]`} /></label>
                      </div>
                      <button
                        type="button"
                        disabled={busy === r.id || x.courier.trim().length < 2 || x.tracking.trim().length < 3}
                        onClick={() => void send(r, { shipmentId: r.id, courier: x.courier, trackingNumber: x.tracking, ...(x.url ? { trackingUrl: x.url } : {}), ...(x.eta ? { estimatedDeliveryAt: new Date(x.eta + "T12:00:00.000Z").toISOString() } : {}), note: "Parcel handed to courier." }, "dispatch")}
                        className="mt-4 w-full bg-[#C7A46B] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-black transition hover:bg-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {busy === r.id ? "Saving…" : "Confirm courier handover"}
                      </button>
                    </>
                  ) : canUpdate ? (
                    <>
                      <p className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Tracking event update</p>
                      <select value={x.nextStatus} onChange={(e) => set(r, { nextStatus: e.target.value })} aria-label="Next tracking status" className={`${field} mt-3`}>
                        {(next[r.status] || []).map((s) => <option key={s} value={s}>{label(s)}</option>)}
                      </select>
                      <input value={x.location} onChange={(e) => set(r, { location: e.target.value })} placeholder="Current location (optional)" aria-label="Location" className={`${field} mt-2`} />
                      <input value={x.note} onChange={(e) => set(r, { note: e.target.value })} placeholder="Event note / failure reason" aria-label="Event note" className={`${field} mt-2`} />
                      {x.nextStatus === "DELIVERED" && (
                        <label className="mt-3 flex items-start gap-2 text-xs text-amber-200">
                          <input type="checkbox" checked={x.confirmed} onChange={(e) => set(r, { confirmed: e.target.checked })} className="mt-0.5 accent-[#C7A46B]" />
                          I confirm the courier has verified actual delivery.
                        </label>
                      )}
                      <button
                        type="button"
                        disabled={busy === r.id || !x.nextStatus || (x.nextStatus === "DELIVERED" && !x.confirmed) || (["FAILED", "LOST", "DAMAGED", "RETURNED_TO_SENDER"].includes(x.nextStatus) && !x.note.trim())}
                        onClick={() => void send(r, { shipmentId: r.id, status: x.nextStatus, ...(x.location ? { location: x.location } : {}), ...(x.note ? { note: x.note } : {}), ...(x.nextStatus === "DELIVERED" ? { confirmedByCourier: true } : {}) }, "event")}
                        className="mt-4 w-full border border-[#B99A68]/50 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#E7C990] transition hover:border-[#E7C990] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {busy === r.id ? "Saving…" : "Save tracking event"}
                      </button>
                    </>
                  ) : (
                    <p className="text-xs leading-5 text-[#777168]">No manual transition available for this parcel. Use verified courier updates or review the order. Never mark delivered without courier confirmation.</p>
                  )}
                </div>
              </div>
            </article>
          );
        })}
        {!visible.length && <div className="border border-dashed border-[#B99A68]/25 p-12 text-center text-sm text-[#8F887E]">No matching shipments.</div>}
      </div>

      <p className="mt-8 border-l-2 border-[#B99A68]/60 bg-[#111111] p-4 text-xs leading-5 text-[#8F887E]">
        Showing up to 300 parcels. Each supplier pickup group is managed independently while the customer sees one JEEVA order. Shiprocket automation requires valid provider credentials and webhook verification.
      </p>
    </main>
  );
}
