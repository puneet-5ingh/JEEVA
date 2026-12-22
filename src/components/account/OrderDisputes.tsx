"use client";

import { useCallback, useEffect, useState } from "react";
import { DISPUTE_REASONS, DISPUTE_STATUS_LABELS, disputeReasonLabel } from "@/lib/disputes";
import type { DisputeReason, DisputeStatus } from "@prisma/client";

type Dispute = {
  id: string; reason: DisputeReason; status: DisputeStatus; description: string; orderItemId: string | null;
  resolution: string | null; resolvedAmount: string | null; createdAt: string;
  messages: { id: string; authorRole: string; body: string; createdAt: string }[];
};

const roleLabel: Record<string, string> = { BUYER: "You", SELLER: "Seller", ADMIN: "JEEVA" };
const when = (value: string) => new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const field = "mt-1.5 w-full border border-neutral-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#B99A68]";

/** Buyer view: report a problem with a shipped order and follow the conversation. */
export default function OrderDisputes({ orderId, items, eligible, ineligibleReason }: { orderId: string; items: { id: string; label: string }[]; eligible: boolean; ineligibleReason?: string }) {
  const [disputes, setDisputes] = useState<Dispute[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [reason, setReason] = useState<DisputeReason>("NOT_RECEIVED");
  const [itemId, setItemId] = useState("");
  const [description, setDescription] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/customer/orders/${orderId}/disputes`, { cache: "no-store" });
    if (response.ok) setDisputes((await response.json()).disputes);
  }, [orderId]);
  useEffect(() => { void load(); }, [load]);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/customer/orders/${orderId}/disputes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason, orderItemId: itemId || null, description }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not report the problem.");
      setNotice(result.message);
      setFormOpen(false);
      setDescription("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not report the problem.");
    } finally {
      setBusy(false);
    }
  }

  async function reply(id: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/customer/disputes/${id}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: drafts[id] ?? "" }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not send your message.");
      setDrafts((d) => ({ ...d, [id]: "" }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send your message.");
    } finally {
      setBusy(false);
    }
  }

  if (!eligible && disputes.length === 0) return null;

  return (
    <section className="mt-6 border border-onyx/10 bg-white p-6" aria-labelledby="order-problems">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="order-problems" className="font-display text-xl">Problem with this order?</h2>
        {eligible && !formOpen && (
          <button type="button" onClick={() => { setFormOpen(true); setNotice(""); }} className="border border-onyx/30 px-4 py-2 text-[10px] uppercase tracking-wider hover:bg-neutral-50">Report a problem</button>
        )}
      </div>
      {!eligible && ineligibleReason && <p className="mt-2 text-xs text-neutral-500">{ineligibleReason}</p>}
      {notice && <p role="status" className="mt-3 border border-emerald-600/40 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
      {error && <p role="alert" className="mt-3 border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      {formOpen && (
        <div className="mt-4 space-y-3">
          <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-600">What went wrong?
            <select className={field} value={reason} onChange={(e) => setReason(e.target.value as DisputeReason)}>
              {DISPUTE_REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          {items.length > 1 && (
            <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-600">Which item?
              <select className={field} value={itemId} onChange={(e) => setItemId(e.target.value)}>
                <option value="">Whole order</option>
                {items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
              </select>
            </label>
          )}
          <label className="block text-[11px] uppercase tracking-[0.12em] text-neutral-600">Describe the problem
            <textarea className={field} rows={4} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What happened, and what would you like us to do?" />
            <span className={`mt-1 block text-[11px] ${description.trim().length >= 20 ? "text-emerald-700" : "text-neutral-500"}`}>At least 20 characters</span>
          </label>
          <p className="text-xs text-neutral-500">The seller has 48 hours to reply, then JEEVA reviews both sides and decides. For a return of a delivered item, use the return option above.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setFormOpen(false)} className="border border-neutral-300 px-4 py-2 text-[10px] uppercase tracking-wider">Cancel</button>
            <button type="button" disabled={busy || description.trim().length < 20} onClick={submit} className="bg-[#B99A68] px-5 py-2 text-[10px] font-semibold uppercase tracking-wider text-white hover:bg-[#8a6d3b] disabled:opacity-50">{busy ? "Sending…" : "Submit"}</button>
          </div>
        </div>
      )}

      {disputes.map((d) => {
        const open = ["OPEN", "SELLER_RESPONDED", "UNDER_REVIEW"].includes(d.status);
        return (
          <article key={d.id} className="mt-5 border border-neutral-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">{disputeReasonLabel(d.reason)}</p>
              <span className="text-[10px] uppercase tracking-wider text-[#8a6d3b]">{DISPUTE_STATUS_LABELS[d.status]}</span>
            </div>
            <ol className="mt-3 space-y-2">
              {d.messages.map((m) => (
                <li key={m.id} className={`border-l-2 pl-3 text-sm ${m.authorRole === "ADMIN" ? "border-[#B99A68]" : m.authorRole === "SELLER" ? "border-sky-400" : "border-neutral-300"}`}>
                  <p className="text-[10px] uppercase tracking-wider text-neutral-500">{roleLabel[m.authorRole] ?? m.authorRole} · {when(m.createdAt)}</p>
                  <p className="mt-0.5 whitespace-pre-wrap">{m.body}</p>
                </li>
              ))}
            </ol>
            {open ? (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <input className={`${field} mt-0`} value={drafts[d.id] ?? ""} onChange={(e) => setDrafts((x) => ({ ...x, [d.id]: e.target.value }))} placeholder="Add a message" maxLength={2000} />
                <button type="button" disabled={busy || (drafts[d.id] ?? "").trim().length < 2} onClick={() => reply(d.id)} className="border border-onyx/30 px-4 py-2 text-[10px] uppercase tracking-wider disabled:opacity-50">Send</button>
              </div>
            ) : (
              d.resolvedAmount && <p className="mt-3 text-xs text-neutral-600">A refund of ₹{Number(d.resolvedAmount).toFixed(2)} was approved. It shows under Payment & refunds once processed.</p>
            )}
          </article>
        );
      })}
    </section>
  );
}
