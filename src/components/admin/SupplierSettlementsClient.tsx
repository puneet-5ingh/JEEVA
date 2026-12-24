"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Supplier = { id: string; name: string; settlementMode: string | null; balancePaise: number; openPayoutPaise: number; entries: number };
type Payout = { id: string; sellerId: string; supplier: string; amountPaise: number; status: string; reference: string | null; note: string | null; createdAt: string; paidAt: string | null };
type Entry = { id: string; supplier: string; entryType: string; amountPaise: number; description: string | null; reference: string | null; createdAt: string; orderId: string | null };

const inr = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(paise / 100);
const input = "w-full border border-black/15 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const btn = "border border-[#0A0A0A]/50 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] hover:bg-[#0A0A0A]/15 disabled:opacity-40";

export default function SupplierSettlementsClient({ suppliers, payouts, entries, windowDays }: { suppliers: Supplier[]; payouts: Payout[]; entries: Entry[]; windowDays: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [pay, setPay] = useState<Record<string, { reference: string; date: string }>>({});
  const [adjust, setAdjust] = useState({ sellerId: "", amount: "", reason: "" });

  async function act(body: Record<string, unknown>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    setMsg(null);
    try {
      const response = await fetch("/api/admin/finance/suppliers", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string; skipped?: { orderNumber: string; item: string; reason: string }[] };
      if (!response.ok) throw new Error(data.error || "Action failed.");
      const skipped = data.skipped?.length ? " Needs attention: " + data.skipped.slice(0, 5).map((s) => `${s.orderNumber} (${s.reason})`).join("; ") : "";
      setMsg({ ok: true, text: (data.message || "Done.") + skipped });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Action failed." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[.2em] text-[#0A0A0A]">Finance</p>
          <h1 className="mt-2 font-display text-4xl">Supplier settlements</h1>
          <p className="mt-2 max-w-3xl text-sm text-[#5C5C5C]">
            Payables are recorded automatically {windowDays} days after delivery when no return is open, using each supplier&apos;s policy. Percentage commission is charged on selling price; the shipping deduction is the shipping the customer paid. Payouts are marked paid only with a bank/UPI reference.
          </p>
        </div>
        <button type="button" className={btn} disabled={busy} onClick={() => void act({ action: "accrue" })}>Record due payables now</button>
      </header>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-800" : "text-red-800"}`}>{msg.text}</p>}

      <section className="grid gap-3 lg:grid-cols-2">
        {suppliers.map((s) => {
          const available = s.balancePaise - s.openPayoutPaise;
          return (
            <article key={s.id} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <h2 className="text-lg">{s.name}</h2>
                  <p className="mt-1 text-xs text-[#5C5C5C]">
                    {s.settlementMode === "FULL_ACTUAL_COST" ? "Full actual cost" : s.settlementMode === "DEDUCT_SHIPPING_AND_COMMISSION" ? "Cost − commission − shipping" : <span className="text-amber-800">Policy not set: no payables recorded</span>}
                    {" · "}{s.entries} entries
                  </p>
                </div>
                <div className="text-right text-sm tabular-nums">
                  <p className="text-[10px] uppercase text-[#8A8A8A]">Ledger balance</p>
                  <p className="text-xl text-[#0A0A0A]">{inr(s.balancePaise)}</p>
                  <p className="text-[10px] text-[#8A8A8A]">In open payouts {inr(s.openPayoutPaise)} · Available {inr(Math.max(0, available))}</p>
                </div>
              </div>
              {s.settlementMode && available > 0 && (
                <div className="mt-4 flex flex-wrap items-end gap-2">
                  <label className="min-w-[160px] flex-1 text-[10px] uppercase tracking-wider text-[#5C5C5C]">
                    Draft payout (₹)
                    <input className={input} inputMode="decimal" placeholder={(available / 100).toFixed(2)} value={draft[s.id] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [s.id]: e.target.value }))} />
                  </label>
                  <button type="button" className={btn} disabled={busy || !(draft[s.id] ?? "").trim()} onClick={() => void act({ action: "draft", sellerId: s.id, amount: draft[s.id] })}>Create draft</button>
                  <button type="button" className={btn} disabled={busy} onClick={() => setDraft((d) => ({ ...d, [s.id]: (available / 100).toFixed(2) }))}>Full balance</button>
                </div>
              )}
            </article>
          );
        })}
        {suppliers.length === 0 && <p className="text-sm text-[#5C5C5C]">No suppliers.</p>}
      </section>

      <section className="border border-black/10 bg-[#FFFFFF] p-5">
        <h2 className="font-display text-xl">Payouts</h2>
        <div className="mt-3 space-y-3">
          {payouts.map((p) => (
            <div key={p.id} className="border-t border-black/5 pt-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <span>{p.supplier} · <span className="tabular-nums">{inr(p.amountPaise)}</span> · <span className="uppercase text-[#0A0A0A]">{p.status}</span></span>
                <span className="text-xs text-[#8A8A8A]">{new Date(p.createdAt).toLocaleDateString("en-IN")}{p.paidAt ? ` · paid ${new Date(p.paidAt).toLocaleDateString("en-IN")}` : ""}{p.reference ? ` · ref ${p.reference}` : ""}</span>
              </div>
              {p.note && <p className="mt-1 text-xs text-[#8A8A8A]">{p.note}</p>}
              <div className="mt-2 flex flex-wrap items-end gap-2">
                {p.status === "DRAFT" && <button type="button" className={btn} disabled={busy} onClick={() => void act({ action: "approve", payoutId: p.id }, `Approve ${inr(p.amountPaise)} for ${p.supplier}?`)}>Approve</button>}
                {p.status === "APPROVED" && (
                  <>
                    <input className={`${input} max-w-[220px]`} placeholder="Bank UTR / UPI ref" value={pay[p.id]?.reference ?? ""} onChange={(e) => setPay((c) => ({ ...c, [p.id]: { reference: e.target.value, date: c[p.id]?.date ?? new Date().toISOString().slice(0, 10) } }))} />
                    <input type="date" className={`${input} max-w-[170px]`} value={pay[p.id]?.date ?? new Date().toISOString().slice(0, 10)} onChange={(e) => setPay((c) => ({ ...c, [p.id]: { reference: c[p.id]?.reference ?? "", date: e.target.value } }))} />
                    <button
                      type="button"
                      className={btn}
                      disabled={busy || (pay[p.id]?.reference ?? "").trim().length < 4}
                      onClick={() => void act({ action: "pay", payoutId: p.id, reference: pay[p.id]!.reference.trim(), paidOn: pay[p.id]?.date ?? new Date().toISOString().slice(0, 10) }, `Confirm you have ACTUALLY transferred ${inr(p.amountPaise)} to ${p.supplier}?`)}
                    >
                      Mark paid
                    </button>
                  </>
                )}
                {(p.status === "DRAFT" || p.status === "APPROVED") && (
                  <button type="button" className={btn} disabled={busy} onClick={() => { const note = window.prompt("Reason for cancelling this payout?"); if (note) void act({ action: "cancel", payoutId: p.id, note }); }}>Cancel</button>
                )}
              </div>
            </div>
          ))}
          {payouts.length === 0 && <p className="text-sm text-[#5C5C5C]">No payouts yet.</p>}
        </div>
      </section>

      <section className="border border-black/10 bg-[#FFFFFF] p-5">
        <h2 className="font-display text-xl">Manual adjustment</h2>
        <p className="mt-1 text-xs text-[#8A8A8A]">Corrections are added as new entries; existing entries are never edited. Use a negative amount to reduce what JEEVA owes.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-4">
          <select className={input} value={adjust.sellerId} onChange={(e) => setAdjust((a) => ({ ...a, sellerId: e.target.value }))}>
            <option value="">Supplier</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input className={input} placeholder="Amount ₹ (e.g. -250)" value={adjust.amount} onChange={(e) => setAdjust((a) => ({ ...a, amount: e.target.value }))} />
          <input className={`${input} sm:col-span-2`} placeholder="Reason (required)" value={adjust.reason} onChange={(e) => setAdjust((a) => ({ ...a, reason: e.target.value }))} />
        </div>
        <button
          type="button"
          className={`${btn} mt-3`}
          disabled={busy || !adjust.sellerId || !adjust.amount.trim() || adjust.reason.trim().length < 5}
          onClick={() => void act({ action: "adjust", sellerId: adjust.sellerId, amount: adjust.amount.trim(), reason: adjust.reason.trim(), requestKey: crypto.randomUUID() }, "Record this ledger adjustment?").then(() => setAdjust({ sellerId: "", amount: "", reason: "" }))}
        >
          Record adjustment
        </button>
      </section>

      <section className="border border-black/10 bg-[#FFFFFF] p-5">
        <h2 className="font-display text-xl">Recent ledger entries</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-[10px] uppercase tracking-wider text-[#5C5C5C]"><tr><th className="p-2">Date</th><th className="p-2">Supplier</th><th className="p-2">Type</th><th className="p-2">Detail</th><th className="p-2 text-right">Amount</th></tr></thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-t border-black/5">
                  <td className="p-2 text-xs text-[#5C5C5C]">{new Date(e.createdAt).toLocaleDateString("en-IN")}</td>
                  <td className="p-2">{e.supplier}</td>
                  <td className="p-2 text-xs uppercase text-[#0A0A0A]">{e.entryType.replaceAll("_", " ")}</td>
                  <td className="p-2 text-xs text-[#5C5C5C]">{e.orderId ? <a className="underline" href={`/admin/orders/${e.orderId}`}>{e.description ?? e.reference}</a> : e.description ?? e.reference}</td>
                  <td className={`p-2 text-right tabular-nums ${e.amountPaise < 0 ? "text-red-800" : "text-[#0A0A0A]"}`}>{inr(e.amountPaise)}</td>
                </tr>
              ))}
              {entries.length === 0 && <tr><td colSpan={5} className="p-6 text-center text-[#5C5C5C]">No ledger entries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
