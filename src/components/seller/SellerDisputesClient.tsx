"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export type SellerDispute = {
  id: string;
  reasonLabel: string;
  statusLabel: string;
  open: boolean;
  overdue: boolean;
  orderNumber: string;
  itemLabel: string;
  respondBy: string;
  resolution: string | null;
  createdAt: string;
  messages: { id: string; authorRole: string; body: string; createdAt: string }[];
};

const roleLabel: Record<string, string> = { BUYER: "Buyer", SELLER: "You", ADMIN: "JEEVA" };
const when = (value: string) => new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default function SellerDisputesClient({ disputes }: { disputes: SellerDispute[] }) {
  const router = useRouter();
  const [openId, setOpenId] = useState<string | null>(disputes.find((d) => d.open)?.id ?? null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function reply(id: string) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/seller/disputes/${id}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: drafts[id] ?? "" }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not send your reply.");
      setDrafts((d) => ({ ...d, [id]: "" }));
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send your reply.");
    } finally {
      setBusy(false);
    }
  }

  if (!disputes.length) return <p className="text-sm text-[#A7A198]">No disputes. When a buyer reports a problem with one of your orders, it appears here.</p>;

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 p-3 text-sm text-red-300">{error}</p>}
      {disputes.map((d) => {
        const expanded = openId === d.id;
        return (
          <article key={d.id} className={`border p-4 ${d.overdue ? "border-amber-400/50" : "border-[#B99A68]/20"} bg-[#111110]`}>
            <button type="button" onClick={() => setOpenId(expanded ? null : d.id)} aria-expanded={expanded} className="flex w-full flex-wrap items-center justify-between gap-3 text-left">
              <span>
                <span className="block font-display text-lg">{d.reasonLabel} · {d.orderNumber}</span>
                <span className="block text-xs text-[#A7A198]">{d.itemLabel} · opened {when(d.createdAt)}</span>
              </span>
              <span className={`text-[10px] uppercase tracking-[0.16em] ${d.overdue ? "text-amber-300" : d.open ? "text-[#E7C990]" : "text-[#A7A198]"}`}>
                {d.overdue ? "Reply overdue" : d.statusLabel}
              </span>
            </button>
            {expanded && (
              <div className="mt-4 space-y-3">
                {d.open && <p className="text-xs text-[#A7A198]">Please reply by {when(d.respondBy)}. Share what you sent, packing details or tracking proof. JEEVA decides after reading both sides.</p>}
                <ol className="space-y-2">
                  {d.messages.map((m) => (
                    <li key={m.id} className={`border p-3 text-sm ${m.authorRole === "SELLER" ? "border-sky-700/30 bg-sky-950/20" : m.authorRole === "ADMIN" ? "border-[#E7C990]/30 bg-[#E7C990]/5" : "border-white/10"}`}>
                      <p className="text-[10px] uppercase tracking-[0.14em] text-[#A7A198]">{roleLabel[m.authorRole] ?? m.authorRole} · {when(m.createdAt)}</p>
                      <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
                    </li>
                  ))}
                </ol>
                {d.open ? (
                  <div>
                    <label className="block text-[10px] uppercase tracking-[0.14em] text-[#A7A198]" htmlFor={`reply-${d.id}`}>Your reply</label>
                    <textarea id={`reply-${d.id}`} rows={3} maxLength={2000} value={drafts[d.id] ?? ""} onChange={(e) => setDrafts((x) => ({ ...x, [d.id]: e.target.value }))} className="mt-2 w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]" />
                    <button type="button" disabled={busy || (drafts[d.id] ?? "").trim().length < 2} onClick={() => reply(d.id)} className="mt-2 bg-[#D9BD8D] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#090909] transition hover:bg-[#E8D8BD] disabled:opacity-40">
                      {busy ? "Sending…" : "Send reply"}
                    </button>
                  </div>
                ) : (
                  d.resolution && <p className="border border-white/10 p-3 text-sm text-[#D6CFC4]">JEEVA decision: {d.resolution}</p>
                )}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}
