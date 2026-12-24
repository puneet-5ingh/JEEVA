"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type Parcel = {
  shipmentId: string;
  orderId: string;
  orderNumber: string;
  awb: string | null;
  courier: string | null;
  deliveredAt: string | null;
  expectedPaise: number;
};
type Remittance = { id: string; reference: string; remittedAt: string; collected: number; deductions: number; net: number; parcels: number; evidenceNote: string };
type Row = { selected: boolean; collected: string; deduction: string };

const inr = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
const toPaise = (v: string) => {
  const t = v.replace(/[,\s₹]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [w, f = ""] = t.split(".");
  return Number(w) * 100 + Number((f + "00").slice(0, 2));
};
const input = "w-full border border-black/15 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";

export default function CodRemittanceClient({ parcels, history }: { parcels: Parcel[]; history: Remittance[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [reference, setReference] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [bankCredit, setBankCredit] = useState("");
  const [evidence, setEvidence] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const row = (p: Parcel): Row => rows[p.shipmentId] ?? { selected: false, collected: (p.expectedPaise / 100).toFixed(2), deduction: "0" };
  const set = (p: Parcel, patch: Partial<Row>) => setRows((c) => ({ ...c, [p.shipmentId]: { ...row(p), ...patch } }));

  const totals = useMemo(() => {
    let collected = 0, deductions = 0, expected = 0, count = 0, invalid = false;
    for (const p of parcels) {
      const r = rows[p.shipmentId];
      if (!r?.selected) continue;
      const c = toPaise(r.collected), d = toPaise(r.deduction || "0");
      if (c === null || d === null) { invalid = true; continue; }
      collected += c; deductions += d; expected += p.expectedPaise; count += 1;
    }
    return { collected, deductions, expected, net: collected - deductions, count, invalid };
  }, [rows, parcels]);
  const credit = toPaise(bankCredit);
  const matches = credit !== null && credit === totals.net && totals.count > 0 && !totals.invalid;

  async function submit() {
    setBusy(true);
    setMsg(null);
    try {
      const lines = parcels.filter((p) => rows[p.shipmentId]?.selected).map((p) => ({ shipmentId: p.shipmentId, collected: row(p).collected, deduction: row(p).deduction || "0" }));
      const response = await fetch("/api/admin/finance/cod-remittances", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: reference.trim(), remittedAt: date, bankCredit, evidenceNote: evidence.trim(), lines }),
      });
      const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string; settledOrders?: string[]; shortfallOrders?: string[] };
      if (!response.ok) throw new Error(data.error || "Could not record remittance.");
      setMsg({
        ok: true,
        text: `Remittance recorded. Settled: ${data.settledOrders?.length ? data.settledOrders.join(", ") : "none yet (other parcels pending)"}.${data.shortfallOrders?.length ? ` Shortfall left pending: ${data.shortfallOrders.join(", ")}.` : ""}`,
      });
      setRows({}); setReference(""); setBankCredit(""); setEvidence("");
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not record remittance." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <header>
        <p className="text-xs uppercase tracking-[.2em] text-[#0A0A0A]">Finance</p>
        <h1 className="mt-2 font-display text-4xl">COD remittances</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#5C5C5C]">
          Match the courier&apos;s COD remittance to delivered parcels using the bank credit (UTR). A COD payment is marked collected only when every parcel of the order is remitted in full. Shortfalls stay pending for follow-up.
        </p>
      </header>

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${parcels.length ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}>
        <span>{parcels.length ? `${parcels.length} delivered COD parcels are waiting for the courier remittance` : "No delivered COD parcel is waiting for remittance"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · COD</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">COD brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">{parcels.length} parcels awaiting remittance · {history.length} recorded remittances shown.</p>
      </section>

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
        <h2 className="font-display text-xl">Delivered COD parcels awaiting remittance ({parcels.length})</h2>
        {parcels.length === 0 ? (
          <p className="mt-3 text-sm text-[#5C5C5C]">Nothing awaiting remittance.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">
                <tr><th className="p-2">Sr. No.</th><th className="p-2"></th><th className="p-2">Order</th><th className="p-2">AWB / courier</th><th className="p-2">Delivered</th><th className="p-2 text-right">COD due</th><th className="p-2">Collected (₹)</th><th className="p-2">Courier deduction (₹)</th></tr>
              </thead>
              <tbody>
                {parcels.map((p, index) => {
                  const r = row(p);
                  return (
                    <tr key={p.shipmentId} className="border-t border-black/5">
                      <td className="p-2 tabular-nums text-[#5C5C5C]">{index + 1}</td>
                      <td className="p-2"><input type="checkbox" aria-label={`Select ${p.orderNumber}`} checked={r.selected} onChange={(e) => set(p, { selected: e.target.checked })} /></td>
                      <td className="p-2"><a className="underline" href={`/admin/orders/${p.orderId}`}>{p.orderNumber}</a></td>
                      <td className="p-2 text-xs text-[#5C5C5C]">{p.awb ?? "—"}{p.courier ? ` · ${p.courier}` : ""}</td>
                      <td className="p-2 text-xs text-[#5C5C5C]">{p.deliveredAt ? new Date(p.deliveredAt).toLocaleDateString("en-IN") : "—"}</td>
                      <td className="p-2 text-right tabular-nums">{inr(p.expectedPaise)}</td>
                      <td className="p-2"><input className={input} inputMode="decimal" disabled={!r.selected} value={r.collected} onChange={(e) => set(p, { collected: e.target.value })} /></td>
                      <td className="p-2"><input className={input} inputMode="decimal" disabled={!r.selected} value={r.deduction} onChange={(e) => set(p, { deduction: e.target.value })} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
        <h2 className="font-display text-xl">Record remittance</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Bank UTR / reference<input className={input} value={reference} onChange={(e) => setReference(e.target.value)} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Remittance date<input type="date" className={input} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Bank credit received (₹)<input className={input} inputMode="decimal" value={bankCredit} onChange={(e) => setBankCredit(e.target.value)} /></label>
        </div>
        <label className="mt-3 block text-[10px] uppercase tracking-wider text-[#5C5C5C]">Evidence<textarea rows={2} className={input} value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="e.g. Shiprocket COD remittance #1234 + HDFC statement line 13-Dec" /></label>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-4">
          <div><dt className="text-[10px] uppercase text-[#5C5C5C]">Parcels</dt><dd>{totals.count}</dd></div>
          <div><dt className="text-[10px] uppercase text-[#5C5C5C]">COD due</dt><dd>{inr(totals.expected)}</dd></div>
          <div><dt className="text-[10px] uppercase text-[#5C5C5C]">Collected − deductions</dt><dd>{inr(totals.net)}</dd></div>
          <div><dt className="text-[10px] uppercase text-[#5C5C5C]">Bank credit</dt><dd className={matches ? "text-emerald-800" : "text-amber-800"}>{credit === null ? "—" : inr(credit)} {credit !== null && (matches ? "✓ matches" : "≠ mismatch")}</dd></div>
        </dl>
        <button
          type="button"
          disabled={busy || !matches || reference.trim().length < 4 || evidence.trim().length < 5}
          onClick={() => void submit()}
          className="mt-4 bg-[#0A0A0A] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-40"
        >
          {busy ? "Recording…" : "Record remittance"}
        </button>
        {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? "text-emerald-800" : "text-red-800"}`}>{msg.text}</p>}
      </section>

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
        <h2 className="font-display text-xl">Recorded remittances</h2>
        {history.length === 0 ? <p className="mt-3 text-sm text-[#5C5C5C]">None yet.</p> : (
          <div className="mt-3 space-y-2">
            {history.map((h, index) => (
              <div key={h.id} className="flex flex-wrap justify-between gap-2 border-t border-black/5 pt-2 text-sm">
                <span><span className="mr-2 tabular-nums text-xs text-[#8A8A8A]">#{index + 1}</span><span className="font-mono">{h.reference}</span> · {new Date(h.remittedAt).toLocaleDateString("en-IN")} · {h.parcels} parcel(s)</span>
                <span className="tabular-nums text-[#5C5C5C]">collected {inr(h.collected)} − deductions {inr(h.deductions)} = <span className="text-[#0A0A0A]">{inr(h.net)}</span></span>
                <span className="w-full text-xs text-[#8A8A8A]">{h.evidenceNote}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
