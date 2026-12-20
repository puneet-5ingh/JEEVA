"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type WarehouseLine = { id: string; sku: string; title: string; expectedQty: number; pickedQty: number; shortQty: number };

export type WarehouseException = {
  id: string;
  sku: string;
  title: string;
  shortQty: number;
  reason: string;
  status: "OPEN" | "WAITING_STOCK" | "RESOLVED";
  resolution: string | null;
  reportedAt: string;
};

export type WarehouseParcel = {
  id: string;
  orderNumber: string;
  orderStatus: string;
  createdAt: string;
  courier: string | null;
  trackingNumber: string | null;
  bookingState: string | null;
  pickStatus: "NONE" | "PENDING" | "PICKING" | "PICKED" | "PACKED";
  pickingBy: string | null;
  packedBy: string | null;
  packNote: string | null;
  dims: { weightGrams: number; lengthCm: number; breadthCm: number; heightCm: number } | null;
  lines: WarehouseLine[];
  exceptions: WarehouseException[];
};

type Bucket = "TO_PICK" | "PICKING" | "READY_TO_PACK" | "PACKED" | "EXCEPTION";

const BUCKET_LABEL: Record<Bucket, string> = {
  TO_PICK: "To pick",
  PICKING: "Picking",
  READY_TO_PACK: "Ready to pack",
  PACKED: "Packed",
  EXCEPTION: "Needs decision",
};

const REASON_LABEL: Record<string, string> = {
  OUT_OF_STOCK: "Out of stock",
  DAMAGED: "Damaged",
  NOT_FOUND: "Not found on shelf",
  OTHER: "Other",
};

const ORDER_STATUS_LABEL: Record<string, string> = {
  CONFIRMED: "Confirmed",
  PROCESSING: "Processing",
  PACKING: "Ready for courier pickup",
  EXCEPTION: "Exception",
  ON_HOLD: "On hold",
};

function bucketOf(parcel: WarehouseParcel): Bucket {
  if (parcel.exceptions.some((exception) => exception.status !== "RESOLVED")) return "EXCEPTION";
  if (parcel.pickStatus === "PICKING") return "PICKING";
  if (parcel.pickStatus === "PICKED") return "READY_TO_PACK";
  if (parcel.pickStatus === "PACKED") return "PACKED";
  return "TO_PICK";
}

const input = "w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#C7A46B]";
const button = "border border-[#C7A46B] bg-[#C7A46B] px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-black transition hover:bg-[#E7C990] disabled:cursor-not-allowed disabled:opacity-40";
const ghost = "border border-[#B99A68]/30 px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-[#E7C990] transition hover:bg-[#C7A46B]/10 disabled:cursor-not-allowed disabled:opacity-40";
const danger = "border border-red-500/50 px-4 py-2 text-[11px] uppercase tracking-[0.14em] text-red-200 transition hover:bg-red-950/30 disabled:cursor-not-allowed disabled:opacity-40";

export default function WarehouseClient({ parcels, isOwner }: { parcels: WarehouseParcel[]; isOwner: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState<Bucket | "ALL">("ALL");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [printId, setPrintId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const result: Record<Bucket, number> = { TO_PICK: 0, PICKING: 0, READY_TO_PACK: 0, PACKED: 0, EXCEPTION: 0 };
    for (const parcel of parcels) result[bucketOf(parcel)] += 1;
    return result;
  }, [parcels]);

  const visible = parcels.filter((parcel) => filter === "ALL" || bucketOf(parcel) === filter);
  const printParcel = printId ? parcels.find((parcel) => parcel.id === printId) ?? null : null;

  useEffect(() => {
    if (!printId) return;
    const timer = window.setTimeout(() => {
      window.print();
      setPrintId(null);
    }, 50);
    return () => window.clearTimeout(timer);
  }, [printId]);

  async function act(path: string, body: Record<string, unknown>, key: string): Promise<boolean> {
    setBusy(key);
    setMessage(null);
    try {
      const response = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMessage({ tone: "error", text: data.error || "Action failed. Refresh and try again." });
        return false;
      }
      setMessage({ tone: "ok", text: data.message || "Saved." });
      router.refresh();
      return true;
    } catch {
      setMessage({ tone: "error", text: "Connection error. Check the network and try again." });
      return false;
    } finally {
      setBusy(null);
    }
  }

  const parcelPath = (id: string) => `/api/admin/warehouse/shipments/${encodeURIComponent(id)}`;
  const exceptionPath = (id: string) => `/api/admin/warehouse/exceptions/${encodeURIComponent(id)}`;

  return (
    <div className="space-y-6">
      <style>{`@media print {
        body * { visibility: hidden !important; }
        #pick-print, #pick-print * { visibility: visible !important; }
        #pick-print { position: absolute; left: 0; top: 0; width: 100%; color: #000; background: #fff; padding: 16px; }
      }`}</style>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {(Object.keys(BUCKET_LABEL) as Bucket[]).map((bucket) => (
          <button
            key={bucket}
            type="button"
            onClick={() => setFilter(filter === bucket ? "ALL" : bucket)}
            className={`border p-4 text-left transition ${filter === bucket ? "border-[#C7A46B] bg-[#C7A46B]/10" : "border-[#B99A68]/20 bg-[#111111] hover:border-[#C7A46B]/50"}`}
          >
            <p className={`text-[10px] uppercase tracking-[0.16em] ${bucket === "EXCEPTION" && counts[bucket] > 0 ? "text-amber-300" : "text-[#887B67]"}`}>{BUCKET_LABEL[bucket]}</p>
            <p className="mt-2 font-serif text-3xl text-[#F5F0E7]">{counts[bucket]}</p>
          </button>
        ))}
      </div>

      {message && (
        <p role="status" className={`border px-4 py-3 text-sm ${message.tone === "ok" ? "border-emerald-500/30 text-emerald-200" : "border-red-500/40 text-red-200"}`}>
          {message.text}
        </p>
      )}

      {visible.length === 0 ? (
        <div className="border border-[#B99A68]/20 bg-[#111111] p-6 text-sm text-[#A7A198]">
          No parcels in this stage. Parcels appear here once their order is confirmed and split into parcels.
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map((parcel) => (
            <ParcelCard
              key={parcel.id}
              parcel={parcel}
              isOwner={isOwner}
              busyKey={busy}
              onParcel={(body, key) => act(parcelPath(parcel.id), body, key)}
              onException={(id, body, key) => act(exceptionPath(id), body, key)}
              onPrint={() => setPrintId(parcel.id)}
            />
          ))}
        </div>
      )}

      {printParcel && (
        <div id="pick-print" className="hidden print:block">
          <h2 style={{ fontSize: 20, fontWeight: 700 }}>Pick list: {printParcel.orderNumber}</h2>
          <p style={{ fontSize: 12 }}>Parcel {printParcel.id}{printParcel.courier ? ` · ${printParcel.courier}` : ""}</p>
          <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 12, fontSize: 13 }}>
            <thead>
              <tr>
                <th style={{ textAlign: "left", borderBottom: "1px solid #000", padding: 6 }}>SKU</th>
                <th style={{ textAlign: "left", borderBottom: "1px solid #000", padding: 6 }}>Item</th>
                <th style={{ textAlign: "right", borderBottom: "1px solid #000", padding: 6 }}>Qty</th>
                <th style={{ textAlign: "center", borderBottom: "1px solid #000", padding: 6 }}>Picked</th>
              </tr>
            </thead>
            <tbody>
              {printParcel.lines.map((line) => (
                <tr key={line.id}>
                  <td style={{ padding: 6, borderBottom: "1px solid #ccc" }}>{line.sku}</td>
                  <td style={{ padding: 6, borderBottom: "1px solid #ccc" }}>{line.title}</td>
                  <td style={{ padding: 6, borderBottom: "1px solid #ccc", textAlign: "right" }}>{line.expectedQty}</td>
                  <td style={{ padding: 6, borderBottom: "1px solid #ccc", textAlign: "center" }}>☐</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ParcelCard({
  parcel,
  isOwner,
  busyKey,
  onParcel,
  onException,
  onPrint,
}: {
  parcel: WarehouseParcel;
  isOwner: boolean;
  busyKey: string | null;
  onParcel: (body: Record<string, unknown>, key: string) => Promise<boolean>;
  onException: (id: string, body: Record<string, unknown>, key: string) => Promise<boolean>;
  onPrint: () => void;
}) {
  const key = (suffix: string) => `${parcel.id}:${suffix}`;
  const disabled = busyKey !== null;
  const openExceptions = parcel.exceptions.filter((exception) => exception.status !== "RESOLVED");
  const allPicked = parcel.lines.every((line) => line.pickedQty >= line.expectedQty);
  const pickedTotal = parcel.lines.reduce((sum, line) => sum + line.pickedQty, 0);
  const expectedTotal = parcel.lines.reduce((sum, line) => sum + line.expectedQty, 0);
  const bucket = bucketOf(parcel);
  const booked = Boolean(parcel.bookingState || parcel.trackingNumber);

  const [sku, setSku] = useState("");
  const [dims, setDims] = useState({ weightGrams: "", lengthCm: "", breadthCm: "", heightCm: "" });
  const [note, setNote] = useState("");
  const [short, setShort] = useState({ sku: "", qty: "1", reason: "OUT_OF_STOCK", note: "" });
  const [showShort, setShowShort] = useState(false);
  const [decisionNote, setDecisionNote] = useState("");

  // Lines that still have units to pick (not picked, not reported missing).
  const pickable = parcel.lines.filter((line) => line.expectedQty - line.shortQty - line.pickedQty > 0);

  async function scan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = sku.trim();
    if (!code) return;
    const ok = await onParcel({ action: "scan", sku: code }, key("scan"));
    if (ok) setSku("");
  }

  async function reportShort(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = await onParcel(
      {
        action: "short",
        sku: short.sku,
        qty: Number(short.qty),
        reason: short.reason,
        note: short.note.trim() || undefined,
      },
      key("short"),
    );
    if (ok) {
      setShort({ sku: "", qty: "1", reason: "OUT_OF_STOCK", note: "" });
      setShowShort(false);
    }
  }

  async function pack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const ok = await onParcel(
      {
        action: "pack",
        weightGrams: Number(dims.weightGrams),
        lengthCm: Number(dims.lengthCm),
        breadthCm: Number(dims.breadthCm),
        heightCm: Number(dims.heightCm),
        note: note.trim() || undefined,
      },
      key("pack"),
    );
    if (ok) {
      setDims({ weightGrams: "", lengthCm: "", breadthCm: "", heightCm: "" });
      setNote("");
    }
  }

  return (
    <article className="border border-[#B99A68]/20 bg-[#111111] p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-[#887B67]">
            Order {parcel.orderNumber} · {ORDER_STATUS_LABEL[parcel.orderStatus] ?? parcel.orderStatus}
          </p>
          <h2 className="mt-1 font-serif text-xl text-[#F5F0E7]">{BUCKET_LABEL[bucket]}</h2>
          <p className="mt-1 text-xs text-[#8F887E]">
            {pickedTotal} of {expectedTotal} units picked
            {parcel.pickingBy ? ` · picking: ${parcel.pickingBy}` : ""}
            {parcel.packedBy ? ` · packed by: ${parcel.packedBy}` : ""}
            {booked ? " · courier booked" : ""}
          </p>
        </div>
        <button type="button" onClick={onPrint} disabled={disabled} className={ghost}>Print pick list</button>
      </header>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="text-[10px] uppercase tracking-[0.14em] text-[#887B67]">
            <tr>
              <th className="py-2 pr-3 font-medium">SKU</th>
              <th className="py-2 pr-3 font-medium">Item</th>
              <th className="py-2 pr-3 font-medium">Picked</th>
              <th className="py-2 pr-3 font-medium">Missing</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#B99A68]/10">
            {parcel.lines.map((line) => {
              const done = line.pickedQty >= line.expectedQty;
              return (
                <tr key={line.id}>
                  <td className="py-2 pr-3 font-mono text-xs text-[#E7C990]">{line.sku}</td>
                  <td className="py-2 pr-3 text-[#F5F0E7]">{line.title}</td>
                  <td className={`py-2 pr-3 ${done ? "text-emerald-300" : "text-[#A7A198]"}`}>{line.pickedQty} / {line.expectedQty}</td>
                  <td className={`py-2 pr-3 ${line.shortQty > 0 ? "text-amber-300" : "text-[#5E584F]"}`}>{line.shortQty > 0 ? line.shortQty : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {parcel.exceptions.length > 0 && (
        <div className="mt-5 space-y-3 border border-amber-500/30 bg-amber-950/10 p-4">
          <p className="text-[10px] uppercase tracking-[0.16em] text-amber-300">Missing items</p>
          {parcel.exceptions.map((exception) => {
            const open = exception.status !== "RESOLVED";
            return (
              <div key={exception.id} className="space-y-3">
                <p className="text-sm text-[#F5F0E7]">
                  {exception.shortQty} × {exception.title} <span className="font-mono text-xs text-[#E7C990]">({exception.sku})</span>
                  <span className="text-[#A7A198]"> · {REASON_LABEL[exception.reason] ?? exception.reason}</span>
                  {exception.status === "WAITING_STOCK" && <span className="text-amber-300"> · waiting for stock</span>}
                  {!open && <span className="text-emerald-300"> · resolved: {exception.resolution?.replaceAll("_", " ").toLowerCase()}</span>}
                </p>
                {open && (
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={disabled} className={button} onClick={() => onException(exception.id, { action: "found" }, key(`found:${exception.id}`))}>
                      Found it, resume picking
                    </button>
                    {exception.status === "OPEN" && (
                      <button type="button" disabled={disabled} className={ghost} onClick={() => onException(exception.id, { action: "wait" }, key(`wait:${exception.id}`))}>
                        Wait for stock
                      </button>
                    )}
                  </div>
                )}
                {open && isOwner && (
                  <div className="space-y-2 border-t border-amber-500/20 pt-3">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-[#887B67]">Owner decision (money or stock)</p>
                    <input
                      value={decisionNote}
                      onChange={(event) => setDecisionNote(event.target.value)}
                      placeholder="Reason for this decision (min 3 characters)"
                      maxLength={300}
                      className={input}
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={disabled || decisionNote.trim().length < 3}
                        className={ghost}
                        onClick={() => onException(exception.id, { action: "ship-without", note: decisionNote.trim() }, key(`ship:${exception.id}`))}
                      >
                        Ship without missing units
                      </button>
                      <button
                        type="button"
                        disabled={disabled || decisionNote.trim().length < 3}
                        className={danger}
                        onClick={() => onException(exception.id, { action: "cancel-order", note: decisionNote.trim() }, key(`cancel:${exception.id}`))}
                      >
                        Cancel order
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-5 border-t border-[#B99A68]/15 pt-5">
        {(parcel.pickStatus === "NONE" || parcel.pickStatus === "PENDING") && (
          <button type="button" onClick={() => onParcel({ action: "start" }, key("start"))} disabled={disabled} className={button}>
            {busyKey === key("start") ? "Starting…" : "Start picking"}
          </button>
        )}

        {parcel.pickStatus === "PICKING" && (
          <div className="space-y-4">
            <form onSubmit={scan} className="flex flex-wrap gap-3">
              <label className="min-w-[220px] flex-1">
                <span className="mb-1 block text-[10px] uppercase tracking-[0.14em] text-[#887B67]">Scan or type SKU</span>
                <input value={sku} onChange={(event) => setSku(event.target.value)} className={input} autoComplete="off" autoFocus maxLength={80} disabled={disabled} />
              </label>
              <button type="submit" disabled={disabled || !sku.trim()} className={`${button} self-end`}>Scan</button>
            </form>

            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => onParcel({ action: "complete" }, key("complete"))} disabled={disabled || !allPicked || openExceptions.length > 0} className={button}>
                Finish picking
              </button>
              {!allPicked && openExceptions.length === 0 && <span className="text-xs text-[#8F887E]">Scan every unit to finish, or report what is missing.</span>}
              {openExceptions.length > 0 && <span className="text-xs text-amber-300">Resolve the missing item first.</span>}
              <button type="button" onClick={() => setShowShort((value) => !value)} disabled={disabled || pickable.length === 0} className={ghost}>
                {showShort ? "Cancel missing report" : "Report missing item"}
              </button>
            </div>

            {showShort && (
              <form onSubmit={reportShort} className="grid gap-3 border border-[#B99A68]/20 bg-[#090909] p-4 md:grid-cols-4">
                <label className="md:col-span-2"><span className="mb-1 block text-xs text-[#A7A198]">Item</span>
                  <select value={short.sku} onChange={(e) => setShort({ ...short, sku: e.target.value })} required className={input}>
                    <option value="">Choose an item</option>
                    {pickable.map((line) => (
                      <option key={line.id} value={line.sku}>{line.sku} · {line.title}</option>
                    ))}
                  </select></label>
                <label><span className="mb-1 block text-xs text-[#A7A198]">Missing units</span>
                  <input type="number" min={1} required value={short.qty} onChange={(e) => setShort({ ...short, qty: e.target.value })} className={input} /></label>
                <label><span className="mb-1 block text-xs text-[#A7A198]">Reason</span>
                  <select value={short.reason} onChange={(e) => setShort({ ...short, reason: e.target.value })} className={input}>
                    {Object.entries(REASON_LABEL).map(([value, text]) => (
                      <option key={value} value={value}>{text}</option>
                    ))}
                  </select></label>
                <label className="md:col-span-3"><span className="mb-1 block text-xs text-[#A7A198]">Note (optional)</span>
                  <input value={short.note} onChange={(e) => setShort({ ...short, note: e.target.value })} maxLength={300} className={input} /></label>
                <div className="flex items-end"><button type="submit" disabled={disabled || !short.sku} className={button}>Record missing item</button></div>
              </form>
            )}

            {openExceptions.length === 0 && (
              <p className="text-xs text-[#5E584F]">Start picking, scan each unit, then finish picking.</p>
            )}
          </div>
        )}

        {parcel.pickStatus === "PICKED" && openExceptions.length === 0 && (
          <form onSubmit={pack} className="space-y-4">
            <p className="text-[10px] uppercase tracking-[0.14em] text-[#887B67]">Package details</p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <label><span className="mb-1 block text-xs text-[#A7A198]">Weight (g)</span>
                <input type="number" min={1} max={50000} required value={dims.weightGrams} onChange={(e) => setDims({ ...dims, weightGrams: e.target.value })} className={input} /></label>
              <label><span className="mb-1 block text-xs text-[#A7A198]">Length (cm)</span>
                <input type="number" min={1} max={200} required value={dims.lengthCm} onChange={(e) => setDims({ ...dims, lengthCm: e.target.value })} className={input} /></label>
              <label><span className="mb-1 block text-xs text-[#A7A198]">Breadth (cm)</span>
                <input type="number" min={1} max={200} required value={dims.breadthCm} onChange={(e) => setDims({ ...dims, breadthCm: e.target.value })} className={input} /></label>
              <label><span className="mb-1 block text-xs text-[#A7A198]">Height (cm)</span>
                <input type="number" min={1} max={200} required value={dims.heightCm} onChange={(e) => setDims({ ...dims, heightCm: e.target.value })} className={input} /></label>
            </div>
            <label className="block"><span className="mb-1 block text-xs text-[#A7A198]">Internal note (optional)</span>
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className={input} /></label>
            <button type="submit" disabled={disabled} className={button}>{busyKey === key("pack") ? "Saving…" : "Pack parcel"}</button>
          </form>
        )}

        {parcel.pickStatus === "PICKED" && openExceptions.length > 0 && (
          <p className="text-sm text-amber-300">Resolve the missing item before packing.</p>
        )}

        {parcel.pickStatus === "PACKED" && (
          <div className="space-y-2 text-sm text-[#A7A198]">
            <p>Packed{parcel.dims ? ` · ${parcel.dims.weightGrams} g · ${parcel.dims.lengthCm} × ${parcel.dims.breadthCm} × ${parcel.dims.heightCm} cm` : ""}.</p>
            {parcel.packNote && <p className="text-xs text-[#8F887E]">Note: {parcel.packNote}</p>}
            <p className="text-xs text-[#8F887E]">{booked ? "Courier is booked for this parcel." : "Book the courier from the order page next. Package details are locked after booking."}</p>
          </div>
        )}
      </div>
    </article>
  );
}
