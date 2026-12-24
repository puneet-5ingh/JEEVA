"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Product = { id: string; title: string };
type Row = { id: string; title: string; code: string | null; type: string; value: number; status: string; rejectionReason: string | null; endsAt: string | null };

const input = "mt-1 w-full border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const button = "border border-[#0A0A0A]/40 px-3 py-2 text-[11px] uppercase tracking-[0.16em] text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10 disabled:opacity-40";

export default function SellerPromotionsClient({ products, promotions }: { products: Product[]; promotions: Row[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  async function call(url: string, body: unknown, method: "POST" | "PATCH" = "POST") {
    setBusy(true);
    setMessage(null);
    const res = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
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
      code: String(form.get("code") ?? "").trim(),
      minOrderAmount: num("minOrderAmount"),
      startsAt: String(form.get("startsAt") ?? "") ? new Date(String(form.get("startsAt"))).toISOString() : "",
      endsAt: String(form.get("endsAt") ?? "") ? new Date(String(form.get("endsAt"))).toISOString() : "",
      productIds: selected,
    });
    if (ok) { formEl.reset(); setSelected([]); setMessage("Offer sent to JEEVA for approval. Once approved it applies automatically at checkout."); }
  }

  return (
    <div className="space-y-8">
      <form onSubmit={create} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5 space-y-4" aria-label="Create promotion">
        <p className="text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">New offer</p>
        <p className="text-xs leading-5 text-[#5C5C5C]">After JEEVA approves an offer it applies at checkout: automatically, or, if you set a coupon code, only when the buyer enters that code (share the code with your buyers yourself). <strong className="font-semibold text-[#0A0A0A]">You fund the offer:</strong> the discount (and the delivery charge, for free delivery) is deducted from your payout. If a JEEVA deal on the same product gives a lower price, the deal applies instead and nothing is deducted. Free delivery applies only when every item in the buyer&apos;s bag is covered by a free-delivery offer.</p>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="text-xs text-[#5C5C5C]">Title<input name="title" required minLength={3} maxLength={80} className={input} /></label>
          <label className="text-xs text-[#5C5C5C]">Type
            <select name="type" className={input}><option value="PERCENT_OFF">Percent off</option><option value="FLAT_OFF">Flat amount off (₹)</option><option value="FREE_SHIPPING">Free shipping</option></select>
          </label>
          <label className="text-xs text-[#5C5C5C]">Value (% or ₹; leave blank for free delivery)<input name="value" type="number" min={0} step="0.01" className={input} /></label>
          <label className="text-xs text-[#5C5C5C]">Coupon code (optional; blank = automatic)<input name="code" maxLength={20} pattern="[A-Za-z0-9]{3,20}" placeholder="SAVE10" className={`${input} uppercase`} /></label>
          <label className="text-xs text-[#5C5C5C]">Minimum order (₹)<input name="minOrderAmount" type="number" min={0} step="0.01" className={input} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-[#5C5C5C]">Starts<input name="startsAt" type="datetime-local" className={input} /></label>
            <label className="text-xs text-[#5C5C5C]">Ends<input name="endsAt" type="datetime-local" className={input} /></label>
          </div>
        </div>
        <fieldset>
          <legend className="text-xs text-[#5C5C5C]">Products ({selected.length} selected)</legend>
          <div className="mt-2 grid max-h-56 gap-1 overflow-y-auto md:grid-cols-3">
            {products.map((p) => (
              <label key={p.id} className="flex items-center gap-2 border border-black/5 px-3 py-2 text-xs text-[#0A0A0A] hover:border-[#0A0A0A]/40">
                <input type="checkbox" checked={selected.includes(p.id)} onChange={(e) => setSelected((cur) => (e.target.checked ? [...cur, p.id] : cur.filter((x) => x !== p.id)))} />
                {p.title}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex items-center gap-4">
          <button type="submit" disabled={busy || selected.length === 0} className={button}>Submit for approval</button>
          {message ? <p role="status" className="text-xs text-[#0A0A0A]">{message}</p> : null}
        </div>
      </form>

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5" aria-label="Your promotions">
        <p className="mb-4 text-[10px] uppercase tracking-[0.18em] text-[#0A0A0A]">Your offers</p>
        {promotions.length ? (
          <ul className="divide-y divide-black/10">
            {promotions.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="text-[#0A0A0A]">{p.title} {p.code ? <span className="text-[#0A0A0A]">· code {p.code}</span> : <span className="text-xs text-[#8A8A8A]">· automatic</span>}</p>
                  <p className="text-xs text-[#8A8A8A]">{p.type === "PERCENT_OFF" ? `${p.value}% off` : p.type === "FLAT_OFF" ? `₹${p.value} off` : "Free delivery"} · {p.status.replaceAll("_", " ").toLowerCase()}{p.endsAt ? ` · ends ${new Date(p.endsAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}` : ""}{p.rejectionReason ? ` · ${p.rejectionReason}` : ""}</p>
                </div>
                <div className="flex gap-2">
                  {p.status === "ACTIVE" ? <button className={button} disabled={busy} onClick={() => call(`/api/seller/promotions/${p.id}`, { action: "pause" }, "PATCH")}>Pause</button> : null}
                  {p.status === "PAUSED" ? <button className={button} disabled={busy} onClick={() => call(`/api/seller/promotions/${p.id}`, { action: "resume" }, "PATCH")}>Resume</button> : null}
                  {["PENDING_APPROVAL", "ACTIVE", "PAUSED"].includes(p.status) ? <button className={button} disabled={busy} onClick={() => call(`/api/seller/promotions/${p.id}`, { action: "end" }, "PATCH")}>End</button> : null}
                </div>
              </li>
            ))}
          </ul>
        ) : <p className="py-6 text-center text-sm text-[#8A8A8A]">No offers yet.</p>}
      </section>
    </div>
  );
}
