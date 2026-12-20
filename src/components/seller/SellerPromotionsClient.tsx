"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Product = { id: string; title: string };
type Row = { id: string; title: string; code: string | null; type: string; value: number; status: string; rejectionReason: string | null; endsAt: string | null };

const input = "mt-1 w-full border border-[#B99A68]/25 bg-[#0B0B0A] px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#D9BD8D]";
const button = "border border-[#B99A68]/40 px-3 py-2 text-[11px] uppercase tracking-[0.16em] text-[#E7C990] transition hover:bg-[#B99A68]/10 disabled:opacity-40";

export default function SellerPromotionsClient({ products, promotions }: { products: Product[]; promotions: Row[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  async function call(url: string, body: unknown) {
    setBusy(true);
    setMessage(null);
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMessage(data.error ?? "Something went wrong."); return false; }
    router.refresh();
    return true;
  }

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const num = (key: string) => (String(form.get(key) ?? "").trim() === "" ? undefined : Number(form.get(key)));
    const ok = await call("/api/seller/promotions", {
      title: String(form.get("title") ?? ""),
      type: String(form.get("type") ?? "PERCENT_OFF"),
      value: num("value") ?? 0,
      code: String(form.get("code") ?? ""),
      minOrderAmount: num("minOrderAmount"),
      startsAt: String(form.get("startsAt") ?? "") ? new Date(String(form.get("startsAt"))).toISOString() : "",
      endsAt: String(form.get("endsAt") ?? "") ? new Date(String(form.get("endsAt"))).toISOString() : "",
      productIds: selected,
    });
    if (ok) { formEl.reset(); setSelected([]); setMessage("Promotion sent for owner approval."); }
  }

  return (
    <div className="space-y-8">
      <form onSubmit={create} className="border border-[#B99A68]/20 bg-[#111110] p-5 space-y-4" aria-label="Create promotion">
        <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">New promotion</p>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="text-xs text-[#A7A198]">Title<input name="title" required minLength={3} maxLength={80} className={input} /></label>
          <label className="text-xs text-[#A7A198]">Type
            <select name="type" className={input}><option value="PERCENT_OFF">Percent off</option><option value="FLAT_OFF">Flat amount off (₹)</option><option value="FREE_SHIPPING">Free shipping</option></select>
          </label>
          <label className="text-xs text-[#A7A198]">Value<input name="value" type="number" min={0} step="0.01" className={input} /></label>
          <label className="text-xs text-[#A7A198]">Coupon code (optional)<input name="code" maxLength={20} placeholder="SAVE10" className={`${input} uppercase`} /></label>
          <label className="text-xs text-[#A7A198]">Minimum order (₹)<input name="minOrderAmount" type="number" min={0} step="0.01" className={input} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-[#A7A198]">Starts<input name="startsAt" type="datetime-local" className={input} /></label>
            <label className="text-xs text-[#A7A198]">Ends<input name="endsAt" type="datetime-local" className={input} /></label>
          </div>
        </div>
        <fieldset>
          <legend className="text-xs text-[#A7A198]">Products ({selected.length} selected)</legend>
          <div className="mt-2 grid max-h-56 gap-1 overflow-y-auto md:grid-cols-3">
            {products.map((p) => (
              <label key={p.id} className="flex items-center gap-2 border border-white/5 px-3 py-2 text-xs text-[#F5F0E7] hover:border-[#B99A68]/40">
                <input type="checkbox" checked={selected.includes(p.id)} onChange={(e) => setSelected((cur) => (e.target.checked ? [...cur, p.id] : cur.filter((x) => x !== p.id)))} />
                {p.title}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center gap-4">
          <button type="submit" disabled={busy || selected.length === 0} className={button}>Submit for approval</button>
          {message ? <p role="status" className="text-xs text-[#E7C990]">{message}</p> : null}
        </div>
      </form>

      <section className="border border-[#B99A68]/20 bg-[#111110] p-5" aria-label="Your promotions">
        <p className="mb-4 text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Your promotions</p>
        {promotions.length ? (
          <ul className="divide-y divide-white/10">
            {promotions.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="text-[#F5F0E7]">{p.title} {p.code ? <span className="text-[#E7C990]">· {p.code}</span> : null}</p>
                  <p className="text-xs text-[#777168]">{p.type.replaceAll("_", " ").toLowerCase()} {p.type !== "FREE_SHIPPING" ? p.value : ""} · {p.status.replaceAll("_", " ").toLowerCase()}{p.rejectionReason ? ` · ${p.rejectionReason}` : ""}</p>
                </div>
                <div className="flex gap-2">
                  {p.status === "ACTIVE" ? <button className={button} disabled={busy} onClick={() => call(`/api/seller/promotions/${p.id}`, { action: "pause" })}>Pause</button> : null}
                  {p.status === "PAUSED" ? <button className={button} disabled={busy} onClick={() => call(`/api/seller/promotions/${p.id}`, { action: "resume" })}>Resume</button> : null}
                  {["PENDING_APPROVAL", "ACTIVE", "PAUSED"].includes(p.status) ? <button className={button} disabled={busy} onClick={() => call(`/api/seller/promotions/${p.id}`, { action: "end" })}>End</button> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="py-6 text-center text-sm text-[#777168]">No promotions yet.</p>}
      </section>
    </div>
  );
}
