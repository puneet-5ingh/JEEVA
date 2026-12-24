"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import DeliveryCoverage, { type Coverage } from "@/components/admin/DeliveryCoverage";

type Pin = { pincode: string; city: string | null; state: string | null; isServiceable: boolean; codAvailable: boolean; etaDays: number | null; source: string };
type Method = { id: string; name: string; price: string; freeAbove: string | null; minDays: number; maxDays: number; isActive: boolean; sortOrder: number };
type Policy = { slug: string; title: string; body: string; customised: boolean };

const input = "w-full border border-black/15 bg-[#EFEFEF] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const btn = "border border-[#0A0A0A]/50 px-3 py-2 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] hover:bg-[#0A0A0A]/15 disabled:opacity-40";
const primary = "bg-[#0A0A0A] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FFFFFF] disabled:opacity-40";

export default function StoreSettingsClient({ pins, pinCount, methods, policies, query, coverage }: { pins: Pin[]; pinCount: number; methods: Method[]; policies: Policy[]; query: string; coverage: Coverage }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [bulk, setBulk] = useState({ pins: "", cod: true, eta: "", city: "", state: "" });
  const [methodForm, setMethodForm] = useState<{ id?: string; name: string; price: string; freeAbove: string; minDays: string; maxDays: string; isActive: boolean }>({ name: "", price: "", freeAbove: "", minDays: "3", maxDays: "7", isActive: true });
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [search, setSearch] = useState(query);
  const activeMethods = methods.filter((m) => m.isActive).length;
  const publishedPolicies = policies.filter((p) => p.customised).length;
  const live = coverage.enabled && coverage.configured;
  const noAreas = !live && pinCount === 0;

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    setMsg(null);
    try {
      const response = await fetch("/api/admin/store-settings", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = (await response.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "Could not save.");
      setMsg({ ok: true, text: data.message || "Saved." });
      router.refresh();
      return true;
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not save." });
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <header>
        <p className="text-xs uppercase tracking-[.2em] text-[#0A0A0A]">Store settings</p>
        <h1 className="mt-2 font-display text-4xl">Delivery & policies</h1>
        <p className="mt-2 max-w-3xl text-sm text-[#5C5C5C]">Where you deliver, shipping charges and store policies. With live Shiprocket checks on, delivery areas come from Shiprocket automatically.</p>
      </header>
      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${noAreas || activeMethods === 0 ? "border-warn/40 bg-[#FFFFFF] text-warn" : "border-ok/40 bg-[#F5F5F5] text-ok"}`}>
        <span>
          {noAreas
            ? "No delivery PIN codes yet. Customers cannot check out until you add the areas you deliver to."
            : activeMethods === 0
              ? "No active shipping method. Checkout needs at least one."
              : "Delivery areas and shipping methods are set up."}
        </span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · delivery</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Delivery brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
          {live ? "Live Shiprocket delivery checks" : `${pinCount} PIN codes listed`} · {methods.length} shipping methods ({activeMethods} active) · {publishedPolicies}/{policies.length} policies published by you.
        </p>
      </section>

      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-ok" : "text-alert"}`}>{msg.text}</p>}

      <DeliveryCoverage coverage={coverage} act={act} busy={busy} />

      <details className="group border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5" open={noAreas || undefined}>
        <summary className="cursor-pointer list-none font-display text-xl">Backup PIN list <span className="text-sm text-[#5C5C5C]">({pinCount})</span> <span className="ml-2 align-middle font-sans text-[11px] uppercase tracking-[0.14em] text-[#5C5C5C] group-open:hidden">Show</span></summary>
        <p className="mt-1 text-xs text-[#5C5C5C]">{live ? "Used only if Shiprocket can't be reached." : "Live checks are off, so checkout delivers only to PIN codes listed here."}</p>
        {noAreas && <p className="mt-2 border border-warn/30 bg-warn/[.06] p-3 text-xs text-warn">No PIN codes yet. Customers cannot check out until you add the areas you deliver to.</p>}
        <label className="mt-3 block text-[10px] uppercase tracking-wider text-[#5C5C5C]">Add or update PIN codes (paste many: separated by commas, spaces or new lines)
          <textarea rows={4} className={input} value={bulk.pins} onChange={(e) => setBulk({ ...bulk, pins: e.target.value })} placeholder="110001, 110002, 400001&#10;560001" />
        </label>
        <div className="mt-2 grid gap-2 sm:grid-cols-4">
          <input className={input} placeholder="City (optional)" value={bulk.city} onChange={(e) => setBulk({ ...bulk, city: e.target.value })} />
          <input className={input} placeholder="State (optional)" value={bulk.state} onChange={(e) => setBulk({ ...bulk, state: e.target.value })} />
          <input className={input} placeholder="Delivery days (optional)" inputMode="numeric" value={bulk.eta} onChange={(e) => setBulk({ ...bulk, eta: e.target.value.replace(/\D/g, "") })} />
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={bulk.cod} onChange={(e) => setBulk({ ...bulk, cod: e.target.checked })} /> COD available</label>
        </div>
        <button type="button" className={`${primary} mt-3`} disabled={busy || !bulk.pins.trim()} onClick={async () => {
          if (await act({ action: "upsertPins", pins: bulk.pins, isServiceable: true, codAvailable: bulk.cod, etaDays: bulk.eta ? Number(bulk.eta) : null, city: bulk.city || undefined, state: bulk.state || undefined })) setBulk({ ...bulk, pins: "" });
        }}>Save PIN codes</button>

        <form className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); router.push(`/admin/store-settings?q=${encodeURIComponent(search)}`); }}>
          <input className={`${input} max-w-xs`} placeholder="Search PIN / city / state" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button type="submit" className={btn}>Search</button>
        </form>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="text-[10px] uppercase tracking-wider text-[#0A0A0A]"><tr><th className="p-2 font-normal">Sr. No.</th><th className="p-2">PIN</th><th className="p-2">City / State</th><th className="p-2">ETA</th><th className="p-2">Delivery</th><th className="p-2">COD</th><th className="p-2">Source</th></tr></thead>
            <tbody>
              {pins.map((p, index) => (
                <tr key={p.pincode} className="border-t border-black/5">
                  <td className="p-2 text-xs tabular-nums text-[#8A8A8A]">{index + 1}</td>
                  <td className="p-2 font-mono">{p.pincode}</td>
                  <td className="p-2 text-xs text-[#5C5C5C]">{[p.city, p.state].filter(Boolean).join(", ") || "—"}</td>
                  <td className="p-2 text-xs">{p.etaDays ? `${p.etaDays} days` : "Default"}</td>
                  <td className="p-2"><button type="button" className={btn} disabled={busy} onClick={() => void act({ action: "setPin", pincode: p.pincode, isServiceable: !p.isServiceable, codAvailable: p.codAvailable })}>{p.isServiceable ? "On" : "Off"}</button></td>
                  <td className="p-2"><button type="button" className={btn} disabled={busy || !p.isServiceable} onClick={() => void act({ action: "setPin", pincode: p.pincode, isServiceable: p.isServiceable, codAvailable: !p.codAvailable })}>{p.codAvailable ? "Yes" : "No"}</button></td>
                  <td className="p-2 text-[10px] text-[#8A8A8A]">{p.source}</td>
                </tr>
              ))}
              {pins.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-[#5C5C5C]">No PIN codes match.</td></tr>}
            </tbody>
          </table>
          {pinCount > pins.length && <p className="mt-2 text-[10px] text-[#8A8A8A]">Showing {pins.length} of {pinCount}. Use search to find a specific PIN.</p>}
        </div>
      </details>

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
        <h2 className="font-display text-xl">Shipping methods</h2>
        {methods.length === 0 && <p className="mt-2 border border-warn/30 bg-warn/[.06] p-3 text-xs text-warn">No shipping method yet. Checkout needs at least one active method.</p>}
        <div className="mt-3 space-y-2">
          {methods.map((m, index) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-black/5 pt-2 text-sm">
              <span><span className="mr-2 text-xs tabular-nums text-[#8A8A8A]">#{index + 1}</span>{m.name} · ₹{m.price}{m.freeAbove ? ` (free above ₹${m.freeAbove})` : ""} · {m.minDays}–{m.maxDays} days {m.isActive ? "" : <span className="text-warn">· off</span>}</span>
              <button type="button" className={btn} onClick={() => setMethodForm({ id: m.id, name: m.name, price: m.price, freeAbove: m.freeAbove ?? "", minDays: String(m.minDays), maxDays: String(m.maxDays), isActive: m.isActive })}>Edit</button>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-2 border-t border-black/10 pt-4 sm:grid-cols-6">
          <input className={`${input} sm:col-span-2`} placeholder="Name (e.g. Standard delivery)" value={methodForm.name} onChange={(e) => setMethodForm({ ...methodForm, name: e.target.value })} />
          <input className={input} placeholder="Price ₹" inputMode="decimal" value={methodForm.price} onChange={(e) => setMethodForm({ ...methodForm, price: e.target.value })} />
          <input className={input} placeholder="Free above ₹" inputMode="decimal" value={methodForm.freeAbove} onChange={(e) => setMethodForm({ ...methodForm, freeAbove: e.target.value })} />
          <input className={input} placeholder="Min days" inputMode="numeric" value={methodForm.minDays} onChange={(e) => setMethodForm({ ...methodForm, minDays: e.target.value.replace(/\D/g, "") })} />
          <input className={input} placeholder="Max days" inputMode="numeric" value={methodForm.maxDays} onChange={(e) => setMethodForm({ ...methodForm, maxDays: e.target.value.replace(/\D/g, "") })} />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={methodForm.isActive} onChange={(e) => setMethodForm({ ...methodForm, isActive: e.target.checked })} /> Active</label>
          <button type="button" className={primary} disabled={busy || methodForm.name.trim().length < 2 || !methodForm.price} onClick={async () => {
            if (await act({ action: "saveMethod", id: methodForm.id, name: methodForm.name, price: methodForm.price, freeAbove: methodForm.freeAbove || null, minDays: Number(methodForm.minDays || 0), maxDays: Number(methodForm.maxDays || 0), isActive: methodForm.isActive })) setMethodForm({ name: "", price: "", freeAbove: "", minDays: "3", maxDays: "7", isActive: true });
          }}>{methodForm.id ? "Update method" : "Add method"}</button>
          {methodForm.id && <button type="button" className={btn} onClick={() => setMethodForm({ name: "", price: "", freeAbove: "", minDays: "3", maxDays: "7", isActive: true })}>New instead</button>}
        </div>
      </section>

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
        <h2 className="font-display text-xl">Store policies</h2>
        <p className="mt-1 text-xs text-[#8A8A8A]">Shown in the footer and required for payment-gateway approval. Default text is a starting template. Review it with your legal advisor before launch.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {policies.map((p) => (
            <button key={p.slug} type="button" className={btn} onClick={() => setPolicy(p)}>{p.title}{p.customised ? "" : " (default)"}</button>
          ))}
        </div>
        {policy && (
          <div className="mt-4 space-y-2">
            <input className={input} value={policy.title} onChange={(e) => setPolicy({ ...policy, title: e.target.value })} />
            <textarea rows={18} className={`${input} font-mono text-xs`} value={policy.body} onChange={(e) => setPolicy({ ...policy, body: e.target.value })} />
            <p className="text-[10px] text-[#8A8A8A]">Formatting: blank line = new paragraph, <code>##</code> = heading, <code>-</code> = bullet, <code>1.</code> = numbered step. HTML is not allowed.</p>
            <div className="flex gap-2">
              <button type="button" className={primary} disabled={busy} onClick={async () => { if (await act({ action: "savePolicy", slug: policy.slug, title: policy.title, body: policy.body })) setPolicy(null); }}>Publish</button>
              <a className={btn} href={`/policies/${policy.slug}`} target="_blank" rel="noopener noreferrer">View live</a>
              <button type="button" className={btn} onClick={() => setPolicy(null)}>Close</button>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
