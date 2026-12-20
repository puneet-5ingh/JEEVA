"use client";

import { useState, type FormEvent } from "react";

const input = "w-full border border-white/15 bg-[#0B0B0A] px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const button = "border border-[#B99A68]/50 px-4 py-2 text-xs uppercase tracking-wider text-[#E8D8BD] hover:bg-[#B99A68]/10 disabled:opacity-40";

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
    <form onSubmit={submit} className="space-y-5 border border-[#B99A68]/20 bg-[#111110] p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-[10px] uppercase tracking-wider text-[#8F887E]">Store name
          <input className={`${input} mt-1`} required minLength={2} maxLength={120} value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} />
        </label>
        <label className="text-[10px] uppercase tracking-wider text-[#8F887E]">Contact email
          <input type="email" className={`${input} mt-1`} maxLength={160} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </label>
        <label className="text-[10px] uppercase tracking-wider text-[#8F887E]">Contact phone
          <input className={`${input} mt-1`} maxLength={20} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98xxxxxxx" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy} className={button}>{busy ? "Saving…" : "Save store details"}</button>
        {message && <p role="status" className={`text-sm ${message.tone === "ok" ? "text-emerald-300" : "text-rose-300"}`}>{message.text}</p>}
      </div>
    </form>
  );
}
