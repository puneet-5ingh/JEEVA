"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Msg = { id: string; body: string; fromStaff: boolean; createdAt: string };
type Ticket = { id: string; subject: string; orderRef: string | null; status: string; messages: Msg[] };

const button = "border border-[#B99A68]/40 px-3 py-2 text-[11px] uppercase tracking-[0.16em] text-[#E7C990] transition hover:bg-[#B99A68]/10 disabled:opacity-40";

export default function SellerSupportClient({ tickets }: { tickets: Ticket[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function reply(id: string, event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const text = String(new FormData(formEl).get("message") ?? "");
    setBusy(true);
    setMessage(null);
    const res = await fetch(`/api/seller/support/${id}/reply`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ message: text }) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMessage(data.error ?? "Something went wrong."); return; }
    formEl.reset();
    router.refresh();
  }

  return (
    <div className="space-y-4">
      {message ? <p role="status" className="text-xs text-[#E7C990]">{message}</p> : null}
      {tickets.length ? tickets.map((t) => (
        <article key={t.id} className="border border-[#B99A68]/20 bg-[#111110] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#777168]">
            <span>{t.orderRef ? `Order ${t.orderRef}` : "No order reference"}</span>
            <span>{t.status.replaceAll("_", " ").toLowerCase()}</span>
          </div>
          <p className="mt-2 text-sm text-[#F5F0E7]">{t.subject}</p>
          <ul className="mt-4 space-y-2">
            {t.messages.map((m) => (
              <li key={m.id} className={`border p-3 text-sm ${m.fromStaff ? "border-[#B99A68]/30 text-[#E7C990]" : "border-white/10 text-[#A7A198]"}`}>
                <p className="whitespace-pre-line">{m.body}</p>
                <p className="mt-1 text-[10px] text-[#777168]">{m.fromStaff ? "You / JEEVA" : "Customer"} · {new Date(m.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
              </li>
            ))}
          </ul>
          {["CLOSED", "RESOLVED"].includes(t.status) ? null : (
            <form className="mt-4 flex flex-wrap gap-3" onSubmit={(e) => reply(t.id, e)}>
              <label className="flex-1 text-xs text-[#A7A198]">Reply to customer
                <textarea name="message" required minLength={2} maxLength={2000} rows={2} className="mt-1 w-full border border-[#B99A68]/25 bg-[#0B0B0A] px-3 py-2 text-sm text-[#F5F0E7]" />
              </label>
              <button type="submit" disabled={busy} className={button}>Send reply</button>
            </form>
          )}
        </article>
      )) : <p className="py-8 text-center text-sm text-[#777168]">No support tickets linked to your store yet.</p>}
    </div>
  );
}
