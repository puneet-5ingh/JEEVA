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

  const when = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short" }) : null);
  const describe = (r: Row) => `${r.type === "PERCENT_OFF" ? `${r.value}% off` : r.type === "FLAT_OFF" ? `₹${r.value} off` : "Free delivery"}${r.minOrderAmount ? ` · min ₹${r.minOrderAmount}` : ""}${r.startsAt ? ` · from ${when(r.startsAt)}` : ""}${r.endsAt ? ` · until ${when(r.endsAt)}` : ""}${r.code ? ` · code ${r.code}` : " · automatic"}`;

  return (
    <div className="space-y-8">
      {message ? <p role="status" className="text-sm text-[#E7C990]">{message}</p> : null}
      <section aria-label="Pending promotions">
        <div className="mb-3 flex items-end justify-between">
          <div>
            <p className="mb-1 text-[9px] uppercase tracking-[0.2em] text-[#B99A68]">Approval queue</p>
            <h2 className="font-display text-2xl">Waiting for approval</h2>
          </div>
          <span className="text-[10px] uppercase tracking-widest text-[#777168]">{pending.length} waiting</span>
        </div>
        {pending.length ? (
          <div className="overflow-x-auto border border-[#B99A68]/20 bg-[#111110]">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#B99A68]/20 text-[9px] uppercase tracking-[0.16em] text-[#B99A68]">
                  <th className="px-4 py-3 font-normal">Sr. No.</th>
                  <th className="px-4 py-3 font-normal">Promotion</th>
                  <th className="px-4 py-3 font-normal">Seller</th>
                  <th className="px-4 py-3 font-normal">Offer</th>
                  <th className="px-4 py-3 font-normal">Products</th>
                  <th className="px-4 py-3 text-right font-normal">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#B99A68]/15">
                {pending.map((r, index) => (
                  <tr key={r.id} className="align-top transition hover:bg-[#15130F]">
                    <td className="px-4 py-3 tabular-nums text-[#A7A198]">{index + 1}</td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#F5F0E7]">{r.title}</p>
                      {r.code && <p className="mt-0.5 font-mono text-[11px] text-[#777168]">{r.code}</p>}
                    </td>
                    <td className="px-4 py-3 text-[#C5BFB5]">{r.seller}</td>
                    <td className="px-4 py-3 text-[#C5BFB5]">{describe(r)}</td>
                    <td className="px-4 py-3 text-xs text-[#A7A198]">{r.products.join(", ") || "none"}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2 whitespace-nowrap">
                        <button className={button} disabled={busy} onClick={() => review(r.id, { action: "approve" })}>Approve</button>
                        <button className={button} disabled={busy} onClick={() => {
                          const reason = window.prompt("Reason for rejecting (shown to the seller):", "");
                          if (reason && reason.trim().length >= 3) review(r.id, { action: "reject", reason: reason.trim() });
                        }}>Reject</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="border border-dashed border-[#B99A68]/25 bg-[#111110] p-6 text-center text-sm text-[#777168]">Nothing waiting.</p>}
      </section>
      <section aria-label="Recently reviewed">
        <h2 className="mb-3 text-[11px] uppercase tracking-[0.18em] text-[#B99A68]">Recently reviewed</h2>
        <ul className="divide-y divide-white/10">
          {recent.map((r, index) => (
            <li key={r.id} className="py-3 text-sm">
              {["ACTIVE", "PAUSED"].includes(r.status) ? <button className={`${button} float-right`} disabled={busy} onClick={() => { if (window.confirm(`End "${r.title}" now? Prices go back to normal at checkout.`)) review(r.id, { action: "end" }); }}>End</button> : null}<span className="mr-2 tabular-nums text-xs text-[#777168]">#{index + 1}</span><span className="text-[#F5F0E7]">{r.title}</span> <span className="text-xs text-[#A7A198]">· {describe(r)}</span> <span className="text-xs text-[#777168]">· {r.seller} · {r.status.replaceAll("_", " ").toLowerCase()}{r.rejectionReason ? ` · ${r.rejectionReason}` : ""}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
