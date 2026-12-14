"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Coupon = { id: string; code: string; type: string; value: string; minOrder: string; maxDiscount: string | null; startsAt: string; endsAt: string; usageLimit: number | null; usedCount: number; perUserLimit: number; isActive: boolean };

const input = "w-full border border-white/15 bg-[#090909] px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const btn = "border border-[#B99A68]/50 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#E8D8BD] hover:bg-[#B99A68]/15 disabled:opacity-40";
const today = () => new Date().toISOString().slice(0, 10);

export default function CouponManager({ coupons }: { coupons: Coupon[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState({ code: "", type: "PERCENTAGE", value: "", minOrder: "", maxDiscount: "", startsOn: today(), endsOn: "", usageLimit: "", perUserLimit: "1" });

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setMsg(null);
    try {
      const response = await fetch("/api/admin/coupons", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "Action failed.");
      setMsg({ ok: true, text: data.message || "Done." });
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Action failed." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    const ok = await act({
      action: "create",
      code: form.code,
      type: form.type,
      ...(form.type !== "FREE_SHIPPING" ? { value: form.value } : {}),
      ...(form.minOrder ? { minOrder: form.minOrder } : {}),
      ...(form.maxDiscount && form.type === "PERCENTAGE" ? { maxDiscount: form.maxDiscount } : {}),
      startsOn: form.startsOn,
      endsOn: form.endsOn,
      ...(form.usageLimit ? { usageLimit: Number(form.usageLimit) } : {}),
      perUserLimit: Number(form.perUserLimit || 1),
    });
    if (ok) setForm({ code: "", type: "PERCENTAGE", value: "", minOrder: "", maxDiscount: "", startsOn: today(), endsOn: "", usageLimit: "", perUserLimit: "1" });
  }

  const now = Date.now();
  return (
    <main className="mx-auto max-w-6xl space-y-6 p-5 text-[#F5F0E7] sm:p-8">
      <header>
        <p className="text-xs uppercase tracking-[.2em] text-[#B99A68]">Marketing</p>
        <h1 className="mt-2 font-display text-4xl">Coupons</h1>
        <p className="mt-2 text-sm text-[#A7A198]">Discounts are always recalculated on the server at checkout. Coupons are deactivated, never deleted, so past orders keep their history.</p>
      </header>
      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</p>}

      <section className="border border-white/10 bg-[#111] p-5">
        <h2 className="font-display text-xl">New coupon</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <label className="text-[10px] uppercase tracking-wider text-[#888]">Code<input className={input} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="WELCOME10" /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#888]">Type
            <select className={input} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="PERCENTAGE">Percentage off</option>
              <option value="FIXED">Fixed ₹ off</option>
              <option value="FREE_SHIPPING">Free shipping</option>
            </select>
          </label>
          {form.type !== "FREE_SHIPPING" && (
            <label className="text-[10px] uppercase tracking-wider text-[#888]">{form.type === "PERCENTAGE" ? "Percent (%)" : "Amount (₹)"}<input className={input} inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></label>
          )}
          <label className="text-[10px] uppercase tracking-wider text-[#888]">Minimum order (₹)<input className={input} inputMode="decimal" value={form.minOrder} onChange={(e) => setForm({ ...form, minOrder: e.target.value })} placeholder="0" /></label>
          {form.type === "PERCENTAGE" && (
            <label className="text-[10px] uppercase tracking-wider text-[#888]">Max discount (₹)<input className={input} inputMode="decimal" value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} placeholder="No cap" /></label>
          )}
          <label className="text-[10px] uppercase tracking-wider text-[#888]">Starts<input type="date" className={input} value={form.startsOn} onChange={(e) => setForm({ ...form, startsOn: e.target.value })} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#888]">Ends<input type="date" className={input} value={form.endsOn} onChange={(e) => setForm({ ...form, endsOn: e.target.value })} /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#888]">Total uses<input className={input} inputMode="numeric" value={form.usageLimit} onChange={(e) => setForm({ ...form, usageLimit: e.target.value.replace(/\D/g, "") })} placeholder="Unlimited" /></label>
          <label className="text-[10px] uppercase tracking-wider text-[#888]">Uses per customer<input className={input} inputMode="numeric" value={form.perUserLimit} onChange={(e) => setForm({ ...form, perUserLimit: e.target.value.replace(/\D/g, "") })} /></label>
        </div>
        <button type="button" className={`${btn} mt-4`} disabled={busy || form.code.length < 3 || !form.endsOn || (form.type !== "FREE_SHIPPING" && !form.value)} onClick={() => void create()}>Create coupon</button>
      </section>

      <section className="border border-white/10 bg-[#111] p-5">
        <h2 className="font-display text-xl">All coupons</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="text-[10px] uppercase tracking-wider text-[#888]"><tr><th className="p-2">Code</th><th className="p-2">Offer</th><th className="p-2">Valid</th><th className="p-2">Used</th><th className="p-2">Status</th><th className="p-2"></th></tr></thead>
            <tbody>
              {coupons.map((c) => {
                const expired = new Date(c.endsAt).getTime() < now;
                return (
                  <tr key={c.id} className="border-t border-white/5">
                    <td className="p-2 font-mono">{c.code}</td>
                    <td className="p-2 text-xs text-[#A7A198]">
                      {c.type === "PERCENTAGE" ? `${c.value}% off${c.maxDiscount ? ` (max ₹${c.maxDiscount})` : ""}` : c.type === "FIXED" ? `₹${c.value} off` : "Free shipping"}
                      {Number(c.minOrder) > 0 ? ` · min ₹${c.minOrder}` : ""}
                    </td>
                    <td className="p-2 text-xs text-[#A7A198]">{new Date(c.startsAt).toLocaleDateString("en-IN")} – {new Date(c.endsAt).toLocaleDateString("en-IN")}</td>
                    <td className="p-2 text-xs tabular-nums">{c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ""} · {c.perUserLimit}/customer</td>
                    <td className="p-2 text-xs">{expired ? <span className="text-[#777]">Expired</span> : c.isActive ? <span className="text-emerald-300">Active</span> : <span className="text-amber-300">Paused</span>}</td>
                    <td className="p-2 text-right">{!expired && <button type="button" className={btn} disabled={busy} onClick={() => void act({ action: "toggle", couponId: c.id, active: !c.isActive })}>{c.isActive ? "Pause" : "Activate"}</button>}</td>
                  </tr>
                );
              })}
              {coupons.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-[#888]">No coupons yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
