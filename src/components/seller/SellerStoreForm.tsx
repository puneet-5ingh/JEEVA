"use client";

import { useState, type FormEvent } from "react";

const input = "w-full border border-black/15 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const button = "border border-[#0A0A0A]/50 px-4 py-2 text-xs uppercase tracking-wider text-[#0A0A0A] hover:bg-[#0A0A0A]/10 disabled:opacity-40";

export default function SellerStoreForm({ initial }: { initial: { businessName: string; email: string; phone: string } }) {
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/seller/store", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form), cache: "no-store" });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not save the store details.");
      setMessage({ tone: "ok", text: "Store details saved." });
    } catch (error) {
      setMessage({ tone: "error", text: error instanceof Error ? error.message : "Could not save." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5 border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Store name
          <input className={`${input} mt-1`} required minLength={2} maxLength={120} value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} />
        </label>
        <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Contact email
          <input type="email" className={`${input} mt-1`} maxLength={160} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </label>
        <label className="text-[10px] uppercase tracking-wider text-[#5C5C5C]">Contact phone
          <input className={`${input} mt-1`} maxLength={20} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98xxxxxxx" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy} className={button}>{busy ? "Saving…" : "Save store details"}</button>
        {message && <p role="status" className={`text-sm ${message.tone === "ok" ? "text-emerald-800" : "text-rose-800"}`}>{message.text}</p>}
      </div>
    </form>
  );
}
