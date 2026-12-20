"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Row = { id: string; title: string; code: string | null; type: string; value: number; minOrderAmount: number | null; status: string; seller: string; products: string[]; startsAt: string | null; endsAt: string | null; rejectionReason: string | null };

const button = "border border-[#B99A68]/40 px-3 py-2 text-[11px] uppercase tracking-[0.16em] text-[#E7C990] transition hover:bg-[#B99A68]/10 disabled:opacity-40";

export default function PromotionReviewClient({ pending, recent }: { pending: Row[]; recent: Row[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function review(id: string, body: unknown) {
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/admin/promotions/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMessage(data.error ?? "Something went wrong."); return; }
    setMessage("Saved.");
    router.refresh();
  }

  const describe = (r: Row) => `${r.type.replaceAll("_", " ").toLowerCase()}${r.type !== "FREE_SHIPPING" ? ` ${r.value}` : ""}${r.minOrderAmount ? ` · min ₹${r.minOrderAmount}` : ""}${r.code ? ` · code ${r.code}` : ""}`;

  return (
    <div className="space-y-8">
      {message ? <p role="status" className="text-sm text-[#E7C990]">{message}</p> : null}
      <section aria-label="Pending promotions">
        <h2 className="mb-3 text-[11px] uppercase tracking-[0.18em] text-[#B99A68]">Waiting for approval ({pending.length})</h2>
        {pending.length ? (
          <ul className="space-y-3">
            {pending.map((r) => (
              <li key={r.id} className="border border-[#B99A68]/20 bg-[#111110] p-5">
                <p className="text-[#F5F0E7]">{r.title}</p>
                <p className="mt-1 text-xs text-[#A7A198]">{r.seller} · {describe(r)}</p>
                <p className="mt-1 text-xs text-[#777168]">Products: {r.products.join(", ") || "none"}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button className={button} disabled={busy} onClick={() => review(r.id, { action: "approve" })}>Approve</button>
                  <button className={button} disabled={busy} onClick={() => {
                    const reason = window.prompt("Reason for rejecting (shown to the seller):", "");
                    if (reason && reason.trim().length >= 3) review(r.id, { action: "reject", reason: reason.trim() });
                  }}>Reject</button>
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-[#777168]">Nothing waiting.</p>}
      </section>
      <section aria-label="Recently reviewed">
        <h2 className="mb-3 text-[11px] uppercase tracking-[0.18em] text-[#B99A68]">Recently reviewed</h2>
        <ul className="divide-y divide-white/10">
          {recent.map((r) => (
            <li key={r.id} className="py-3 text-sm">
              <span className="text-[#F5F0E7]">{r.title}</span> <span className="text-xs text-[#777168]">· {r.seller} · {r.status.replaceAll("_", " ").toLowerCase()}{r.rejectionReason ? ` · ${r.rejectionReason}` : ""}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
