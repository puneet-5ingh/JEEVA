"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAdminLive } from "@/lib/admin-live";
import { DISPUTE_STATUS_LABELS, disputeReasonLabel } from "@/lib/disputes";
import type { DisputeReason, DisputeStatus } from "@prisma/client";

type Message = { id: string; authorRole: string; body: string; createdAt: string };
type Dispute = {
  id: string;
  reason: DisputeReason;
  status: DisputeStatus;
  description: string;
  respondBy: string;
  resolution: string | null;
  resolvedAmount: string | null;
  resolvedAt: string | null;
  createdAt: string;
  orderItemId: string | null;
  order: { id: string; orderNumber: string; grandTotal: string; status: string; items: { id: string; titleSnapshot: string; lineTotal: string; quantity: number }[] };
  user: { name: string | null; email: string };
  seller: { id: string; name: string; businessName: string | null } | null;
  messages: Message[];
};

const input = "mt-2 w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const primary = "bg-[#D9BD8D] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#090909] transition hover:bg-[#E8D8BD] disabled:cursor-not-allowed disabled:opacity-40";
const ghost = "border border-[#B99A68]/40 px-4 py-2 text-[11px] uppercase tracking-[0.12em] text-[#E8D8BD] transition hover:bg-[#B99A68]/10 disabled:opacity-40";
const inr = (value: string | number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(value));
const when = (value: string) => new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const roleLabel: Record<string, string> = { BUYER: "Buyer", SELLER: "Seller", ADMIN: "JEEVA" };

export default function DisputesManager() {
  const [tab, setTab] = useState<"open" | "resolved">("open");
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [counts, setCounts] = useState({ open: 0, overdue: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [outcome, setOutcome] = useState<"RESOLVED_REFUND" | "RESOLVED_PARTIAL_REFUND" | "RESOLVED_SELLER" | "CLOSED">("RESOLVED_SELLER");
  const [resolution, setResolution] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const response = await fetch(`/api/admin/disputes?tab=${tab}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load disputes.");
      setDisputes(result.disputes);
      setCounts({ open: result.openCount, overdue: result.overdue });
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load disputes.");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [tab]);

  useEffect(() => { void load(); }, [load]);
  useAdminLive(() => load(true));

  const selected = useMemo(() => disputes.find((d) => d.id === selectedId) ?? null, [disputes, selectedId]);
  useEffect(() => { setMessage(""); setResolution(""); setAmount(""); setOutcome("RESOLVED_SELLER"); }, [selectedId]);
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setSelectedId(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);

  async function act(body: Record<string, unknown>, success: string) {
    if (!selected) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/disputes/${selected.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not save.");
      setNotice(result.message || success);
      if (body.action === "resolve") setSelectedId(null);
      setMessage("");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const disputedItem = selected?.orderItemId ? selected.order.items.find((i) => i.id === selected.orderItemId) : null;
  const ceiling = selected ? Number(disputedItem ? disputedItem.lineTotal : selected.order.grandTotal) : 0;
  const open = selected ? ["OPEN", "SELLER_RESPONDED", "UNDER_REVIEW"].includes(selected.status) : false;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center gap-3">
        {(["open", "resolved"] as const).map((key) => (
          <button key={key} type="button" onClick={() => setTab(key)} aria-pressed={tab === key} className={`border px-4 py-2 text-[10px] uppercase tracking-[0.18em] ${tab === key ? "border-[#E7C990] bg-[#E7C990]/10 text-[#E7C990]" : "border-[#B99A68]/25 text-[#A7A198]"}`}>
            {key === "open" ? `Open (${counts.open})` : "Decided"}
          </button>
        ))}
        {counts.overdue > 0 && <span className="text-xs text-amber-300">{counts.overdue} waiting past the seller&apos;s 48-hour reply time</span>}
      </section>

      {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 p-3 text-sm text-red-300">{error}</p>}
      {notice && <p role="status" className="border border-emerald-700/30 bg-emerald-950/20 p-3 text-sm text-emerald-300">{notice}</p>}

      <section className="overflow-x-auto border border-[#B99A68]/25 bg-[#111111] p-4">
        {loading ? <p className="p-4 text-sm text-[#A7A198]">Loading disputes…</p> : disputes.length === 0 ? (
          <p className="p-4 text-sm text-[#A7A198]">{tab === "open" ? "No open disputes." : "No decided disputes yet."}</p>
        ) : (
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">
              <tr className="border-b border-[#B99A68]/20">
                <th className="py-3 pr-4 font-normal">Sr. No.</th><th className="py-3 pr-4 font-normal">Order</th><th className="py-3 pr-4 font-normal">Problem</th>
                <th className="py-3 pr-4 font-normal">Seller</th><th className="py-3 pr-4 font-normal">Opened</th><th className="py-3 font-normal">Status</th>
              </tr>
            </thead>
            <tbody>
              {disputes.map((d, index) => {
                const overdue = d.status === "OPEN" && new Date(d.respondBy) < new Date();
                return (
                  <tr key={d.id} onClick={() => setSelectedId(d.id)} className="cursor-pointer border-b border-white/5 hover:bg-white/5">
                    <td className="py-3 pr-4 tabular-nums text-[#777168]">{index + 1}</td>
                    <td className="py-3 pr-4">{d.order.orderNumber}</td>
                    <td className="py-3 pr-4">{disputeReasonLabel(d.reason)}</td>
                    <td className="py-3 pr-4 text-[#D6CFC4]">{d.seller ? d.seller.businessName || d.seller.name : "JEEVA store"}</td>
                    <td className="py-3 pr-4 text-[#A7A198]">{when(d.createdAt)}</td>
                    <td className={`py-3 ${overdue ? "text-amber-300" : "text-[#E7DCCB]"}`}>{DISPUTE_STATUS_LABELS[d.status]}{overdue ? " · overdue" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="dispute-title" onClick={() => setSelectedId(null)}>
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto border border-[#B99A68]/30 bg-[#0d0d0c] p-6 text-[#F5F0E7]" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">{DISPUTE_STATUS_LABELS[selected.status]}</p>
                <h2 id="dispute-title" className="mt-1 font-display text-2xl">{disputeReasonLabel(selected.reason)} · {selected.order.orderNumber}</h2>
                <p className="mt-1 text-xs text-[#A7A198]">
                  Buyer {selected.user.name || selected.user.email} · Seller {selected.seller ? selected.seller.businessName || selected.seller.name : "JEEVA store"} · Seller reply due {when(selected.respondBy)}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedId(null)} className="text-[#A7A198] hover:text-white" aria-label="Close">✕</button>
            </div>

            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="text-[10px] uppercase tracking-[0.14em] text-[#777168]">Disputed</dt><dd>{disputedItem ? `${disputedItem.titleSnapshot} × ${disputedItem.quantity} (${inr(disputedItem.lineTotal)})` : `Whole order (${inr(selected.order.grandTotal)})`}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.14em] text-[#777168]">Order status</dt><dd>{selected.order.status.replaceAll("_", " ").toLowerCase()} · <Link href={`/admin/orders/${selected.order.id}`} className="text-[#E7C990] underline-offset-4 hover:underline">Open order</Link></dd></div>
            </dl>

            <h3 className="mt-6 text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Conversation</h3>
            <ol className="mt-2 space-y-2">
              {selected.messages.map((m) => (
                <li key={m.id} className={`border p-3 text-sm ${m.authorRole === "ADMIN" ? "border-[#E7C990]/30 bg-[#E7C990]/5" : m.authorRole === "SELLER" ? "border-sky-700/30 bg-sky-950/20" : "border-white/10"}`}>
                  <p className="text-[10px] uppercase tracking-[0.14em] text-[#A7A198]">{roleLabel[m.authorRole] ?? m.authorRole} · {when(m.createdAt)}</p>
                  <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
                </li>
              ))}
            </ol>

            {open ? (
              <>
                <label className="mt-4 block text-[10px] uppercase tracking-[0.14em] text-[#A7A198]">Message to buyer and seller
                  <textarea className={input} rows={3} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Ask for photos, tracking proof, or explain next steps." />
                </label>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" className={ghost} disabled={busy || message.trim().length < 2} onClick={() => act({ action: "message", body: message }, "Message sent.")}>Send message</button>
                  {selected.status !== "UNDER_REVIEW" && <button type="button" className={ghost} disabled={busy} onClick={() => act({ action: "review" }, "Marked under review.")}>Mark under review</button>}
                </div>

                <section className="mt-6 border-t border-white/10 pt-4">
                  <h3 className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Decision</h3>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {([
                      ["RESOLVED_REFUND", `Full refund (${inr(ceiling)})`],
                      ["RESOLVED_PARTIAL_REFUND", "Partial refund"],
                      ["RESOLVED_SELLER", "In seller's favour"],
                      ["CLOSED", "Close without decision"],
                    ] as const).map(([value, text]) => (
                      <label key={value} className={`flex cursor-pointer items-center gap-2 border p-3 text-sm ${outcome === value ? "border-[#E7C990]" : "border-white/10"}`}>
                        <input type="radio" name="outcome" className="accent-[#B99A68]" checked={outcome === value} onChange={() => setOutcome(value)} />{text}
                      </label>
                    ))}
                  </div>
                  {outcome === "RESOLVED_PARTIAL_REFUND" && (
                    <label className="mt-3 block text-[10px] uppercase tracking-[0.14em] text-[#A7A198]">Refund amount (less than {inr(ceiling)})
                      <input className={input} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 250" />
                    </label>
                  )}
                  <label className="mt-3 block text-[10px] uppercase tracking-[0.14em] text-[#A7A198]">Decision note (buyer and seller see this)
                    <textarea className={input} rows={3} maxLength={2000} value={resolution} onChange={(e) => setResolution(e.target.value)} />
                  </label>
                  <p className="mt-2 text-xs text-[#A7A198]">Saving a refund decision does not send money. After saving, create the refund from the order page. The seller&apos;s payment for this item stays on hold until the dispute is decided.</p>
                  <button type="button" className={`${primary} mt-3`} disabled={busy || resolution.trim().length < 5} onClick={() => act({ action: "resolve", outcome, resolution, amount: outcome === "RESOLVED_PARTIAL_REFUND" ? amount : null }, "Decision saved.")}>
                    {busy ? "Saving…" : "Save decision"}
                  </button>
                </section>
              </>
            ) : (
              <p className="mt-4 border border-white/10 p-3 text-sm text-[#D6CFC4]">
                Decided {selected.resolvedAt ? when(selected.resolvedAt) : ""}{selected.resolvedAmount ? ` · refund ${inr(selected.resolvedAmount)}` : ""}. {selected.resolution}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
