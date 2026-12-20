"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

type Coupon = { id: string; code: string; type: string; value: string; minOrder: string; maxDiscount: string | null; startsAt: string; endsAt: string; usageLimit: number | null; usedCount: number; perUserLimit: number; isActive: boolean };
type Status = "ACTIVE" | "SCHEDULED" | "PAUSED" | "EXPIRED";

const field = "mt-1.5 w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68] [color-scheme:dark]";
const labelCls = "grid gap-1 text-[10px] uppercase tracking-[0.16em] text-[#B99A68]";
const btn = "border border-[#B99A68]/50 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#E8D8BD] transition hover:bg-[#B99A68]/15 disabled:cursor-not-allowed disabled:opacity-40";
const today = () => new Date().toISOString().slice(0, 10);
const money = (v: string | number) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(Number(v));

function offerText(c: { type: string; value: string; maxDiscount: string | null; minOrder: string }) {
  const base = c.type === "PERCENTAGE" ? `${c.value}% off${c.maxDiscount ? ` (up to ₹${money(c.maxDiscount)})` : ""}` : c.type === "FIXED" ? `₹${money(c.value)} off` : "Free shipping";
  return Number(c.minOrder) > 0 ? `${base} on orders above ₹${money(c.minOrder)}` : base;
}

function statusOf(c: Coupon, now: number): Status {
  if (new Date(c.endsAt).getTime() < now) return "EXPIRED";
  if (new Date(c.startsAt).getTime() > now) return "SCHEDULED";
  return c.isActive ? "ACTIVE" : "PAUSED";
}
const STATUS_TONE: Record<Status, string> = {
  ACTIVE: "border-emerald-600/40 text-emerald-300",
  SCHEDULED: "border-sky-500/40 text-sky-200",
  PAUSED: "border-amber-500/40 text-amber-200",
  EXPIRED: "border-stone-500/40 text-stone-400",
};
const STATUS_LABEL: Record<Status, string> = { ACTIVE: "Active", SCHEDULED: "Scheduled", PAUSED: "Paused", EXPIRED: "Expired" };

export default function CouponManager({ coupons }: { coupons: Coupon[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | Status>("ALL");
  const [form, setForm] = useState({ code: "", type: "PERCENTAGE", value: "", minOrder: "", maxDiscount: "", startsOn: today(), endsOn: "", usageLimit: "", perUserLimit: "1" });

  const now = Date.now();
  const rows = useMemo(() => coupons.map((c) => ({ c, status: statusOf(c, now) })), [coupons, now]);
  const counts = useMemo(() => {
    const m: Record<Status, number> = { ACTIVE: 0, SCHEDULED: 0, PAUSED: 0, EXPIRED: 0 };
    for (const r of rows) m[r.status] += 1;
    return m;
  }, [rows]);
  const redemptions = coupons.reduce((n, c) => n + c.usedCount, 0);
  const visible = rows.filter(({ c, status }) => (statusFilter === "ALL" || status === statusFilter) && (!query.trim() || c.code.toLowerCase().includes(query.trim().toLowerCase())));

  // Client-side hints (the server still validates everything).
  const problems: string[] = [];
  if (form.code && form.code.length < 3) problems.push("Code needs at least 3 characters.");
  if (form.type !== "FREE_SHIPPING" && form.value) {
    const v = Number(form.value);
    if (!(v > 0)) problems.push("Value must be greater than zero.");
    if (form.type === "PERCENTAGE" && v > 100) problems.push("A percentage cannot exceed 100.");
  }
  if (form.startsOn && form.endsOn && form.endsOn < form.startsOn) problems.push("End date must be on or after the start date.");
  const preview = offerText({ type: form.type, value: form.value || "0", maxDiscount: form.maxDiscount || null, minOrder: form.minOrder || "0" });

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

  function togglePause(c: Coupon) {
    if (c.isActive && !window.confirm(`Pause coupon ${c.code}? Customers will not be able to use it until it is activated again.`)) return;
    void act({ action: "toggle", couponId: c.id, active: !c.isActive });
  }

  const canCreate = !busy && form.code.length >= 3 && Boolean(form.endsOn) && (form.type === "FREE_SHIPPING" || Boolean(form.value)) && problems.length === 0;

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="Marketing"
        title="Coupons"
        description="Discounts are always recalculated on the server at checkout. Coupons are paused, never deleted, so past orders keep their history."
      />

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${counts.PAUSED ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
        <span>{counts.PAUSED ? `${counts.PAUSED} coupons paused and not usable by customers` : "No coupon is paused"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · offers</span>
      </section>

      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111111] to-[#111111] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Offers brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
          {counts.ACTIVE} active · {counts.SCHEDULED} scheduled · {counts.PAUSED} paused · {redemptions} total redemptions · {coupons.length} coupons in total.
        </p>
      </section>

      <section aria-label="Coupon summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Active now", value: counts.ACTIVE, tone: "text-emerald-300", hint: "Usable by customers today" },
          { label: "Scheduled", value: counts.SCHEDULED, tone: "text-sky-200", hint: "Starts on a future date" },
          { label: "Paused", value: counts.PAUSED, tone: "text-amber-200", hint: "Switched off by the owner" },
          { label: "Total redemptions", value: redemptions, tone: "text-[#E7C990]", hint: "Orders where a coupon was used" },
        ].map((card) => (
          <article key={card.label} className="border border-[#B99A68]/20 bg-[#111111] p-5">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">{card.label}</p>
            <p className={`mt-3 font-display text-3xl tabular-nums ${card.tone}`}>{card.value}</p>
            <p className="mt-2 text-[11px] text-[#777168]">{card.hint}</p>
          </article>
        ))}
      </section>

      {msg && <p role="status" aria-live="polite" className={`mt-4 border px-4 py-3 text-sm ${msg.ok ? "border-emerald-700/40 bg-emerald-950/20 text-emerald-200" : "border-red-500/30 bg-red-950/20 text-red-200"}`}>{msg.text}</p>}

      <section aria-labelledby="new-coupon" className="mt-8 border border-[#B99A68]/20 bg-[#111111] p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Create</p>
            <h2 id="new-coupon" className="mt-1.5 font-display text-2xl">New coupon</h2>
          </div>
          <p className="border border-[#B99A68]/20 bg-[#090909] px-4 py-2 text-xs text-[#D9BD8D]">Preview: <span className="text-[#F5F0E7]">{preview}</span></p>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className={labelCls}>Code<input className={`${field} font-mono uppercase`} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} placeholder="WELCOME10" maxLength={40} /></label>
          <label className={labelCls}>Type
            <select className={field} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="PERCENTAGE">Percentage off</option>
              <option value="FIXED">Fixed ₹ off</option>
              <option value="FREE_SHIPPING">Free shipping</option>
            </select>
          </label>
          {form.type !== "FREE_SHIPPING" && (
            <label className={labelCls}>{form.type === "PERCENTAGE" ? "Percent (%)" : "Amount (₹)"}<input className={field} inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></label>
          )}
          <label className={labelCls}>Minimum order (₹)<input className={field} inputMode="decimal" value={form.minOrder} onChange={(e) => setForm({ ...form, minOrder: e.target.value })} placeholder="0" /></label>
          {form.type === "PERCENTAGE" && (
            <label className={labelCls}>Max discount (₹)<input className={field} inputMode="decimal" value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} placeholder="No cap" /></label>
          )}
          <label className={labelCls}>Starts<input type="date" className={field} value={form.startsOn} onChange={(e) => setForm({ ...form, startsOn: e.target.value })} /></label>
          <label className={labelCls}>Ends<input type="date" className={field} value={form.endsOn} onChange={(e) => setForm({ ...form, endsOn: e.target.value })} /></label>
          <label className={labelCls}>Total uses<input className={field} inputMode="numeric" value={form.usageLimit} onChange={(e) => setForm({ ...form, usageLimit: e.target.value.replace(/\D/g, "") })} placeholder="Unlimited" /></label>
          <label className={labelCls}>Uses per customer<input className={field} inputMode="numeric" value={form.perUserLimit} onChange={(e) => setForm({ ...form, perUserLimit: e.target.value.replace(/\D/g, "") })} /></label>
        </div>

        {problems.length > 0 && (
          <ul className="mt-4 space-y-1 text-xs text-amber-200" aria-live="polite">{problems.map((p) => <li key={p}>• {p}</li>)}</ul>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-[#B99A68]/15 pt-5">
          <button type="button" className="bg-[#C7A46B] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-black transition hover:bg-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-40" disabled={!canCreate} onClick={() => void create()}>
            {busy ? "Saving…" : "Create coupon"}
          </button>
          <span className="text-[11px] text-[#777168]">Codes are unique. Expired coupons stay in the list for history.</span>
        </div>
      </section>

      <section aria-labelledby="all-coupons" className="mt-8 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Manage</p>
            <h2 id="all-coupons" className="mt-1.5 font-display text-2xl">All coupons</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search code" aria-label="Search coupon code" className={`${field} mt-0 w-52 font-mono uppercase`} />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as "ALL" | Status)} aria-label="Filter by status" className={`${field} mt-0 w-44`}>
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="PAUSED">Paused</option>
              <option value="EXPIRED">Expired</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#B99A68]/20">
          <table className="w-full min-w-[820px] text-left text-sm">
            <caption className="sr-only">Coupons</caption>
            <thead className="bg-[#090909] text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">
              <tr className="border-b border-[#B99A68]/20">
                {["Sr. No.", "Code", "Offer", "Valid", "Used", "Status", "Action"].map((h) => <th key={h} scope="col" className="px-4 py-3 text-left font-semibold">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#B99A68]/15">
              {visible.map(({ c, status }, index) => (
                <tr key={c.id} className="transition hover:bg-[#15130F]">
                  <td className="px-4 py-3 tabular-nums text-[#A7A198]">{index + 1}</td>
                  <td className="px-4 py-3 font-mono font-medium">{c.code}</td>
                  <td className="px-4 py-3 text-xs text-[#A7A198]">{offerText(c)}</td>
                  <td className="px-4 py-3 text-xs text-[#A7A198] whitespace-nowrap">{new Date(c.startsAt).toLocaleDateString("en-IN")} – {new Date(c.endsAt).toLocaleDateString("en-IN")}</td>
                  <td className="px-4 py-3 text-xs tabular-nums">
                    {c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ""}
                    <span className="ml-1 text-[#777168]">· {c.perUserLimit}/customer</span>
                  </td>
                  <td className="px-4 py-3"><span className={`border px-2 py-0.5 text-[10px] uppercase tracking-wider ${STATUS_TONE[status]}`}>{STATUS_LABEL[status]}</span></td>
                  <td className="px-4 py-3 text-right">
                    {status !== "EXPIRED" && (
                      <button type="button" className={btn} disabled={busy} onClick={() => togglePause(c)}>{c.isActive ? "Pause" : "Activate"}</button>
                    )}
                  </td>
                </tr>
              ))}
              {!visible.length && <tr><td colSpan={7} className="px-4 py-12 text-center text-sm text-[#8F887E]">{coupons.length ? "No coupons match this view." : "No coupons yet. Create your first one above."}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
