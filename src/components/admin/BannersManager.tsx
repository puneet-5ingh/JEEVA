"use client";

import { useCallback, useEffect, useState } from "react";
import ImageField from "@/components/admin/ImageField";
import { dangerBtn, ghostBtn, inputCls, labelCls, primaryBtn, sendJson } from "@/components/admin/admin-ui";

type Banner = { id: string; title: string; subtitle: string | null; imageUrl: string; linkUrl: string | null; ctaLabel: string | null; placement: string; sortOrder: number; isActive: boolean; startsAt: string | null; endsAt: string | null };
type Draft = { id?: string; title: string; subtitle: string; imageUrl: string; linkUrl: string; ctaLabel: string; placement: "HOME_PROMO" | "SALE_TOP"; sortOrder: number; isActive: boolean; startsAt: string; endsAt: string };
const blank: Draft = { title: "", subtitle: "", imageUrl: "", linkUrl: "", ctaLabel: "", placement: "HOME_PROMO", sortOrder: 0, isActive: true, startsAt: "", endsAt: "" };
const toLocal = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const placementLabel: Record<string, string> = { HOME_PROMO: "Homepage promo row", SALE_TOP: "Sale page top" };

function liveState(b: Banner) {
  const now = Date.now();
  if (!b.isActive) return { text: "hidden", tone: "text-[#777168]" };
  if (b.startsAt && new Date(b.startsAt).getTime() > now) return { text: "scheduled", tone: "text-sky-300" };
  if (b.endsAt && new Date(b.endsAt).getTime() <= now) return { text: "ended", tone: "text-[#777168]" };
  return { text: "live", tone: "text-emerald-300" };
}

export default function BannersManager() {
  const [items, setItems] = useState<Banner[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => setItems((await (await fetch("/api/admin/banners", { cache: "no-store" })).json()).banners ?? []), []);
  useEffect(() => { void load(); }, [load]);

  async function run(url: string, method: string, body?: unknown) {
    setBusy(true); setError("");
    const r = await sendJson(url, method, body);
    setBusy(false);
    if (!r.ok) { setError(r.error); return false; }
    await load(); return true;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between"><p className="text-sm text-[#A7A198]">{items.filter((b) => liveState(b).text === "live").length} live · {items.length} in total. Up to three live banners show per placement.</p>{!draft && <button type="button" className={primaryBtn} onClick={() => setDraft({ ...blank })}>+ New banner</button>}</div>
      {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 p-3 text-sm text-red-300">{error}</p>}
      {draft && (
        <section className="grid gap-5 border border-[#B99A68]/30 bg-[#111110] p-5 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="font-display text-2xl">{draft.id ? "Edit banner" : "New banner"}</h2>
            <label className={labelCls}>Title<input className={inputCls} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="Festive edit · up to 40% off" /></label>
            <label className={labelCls}>Subtitle<input className={inputCls} value={draft.subtitle} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })} /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className={labelCls}>Button text<input className={inputCls} value={draft.ctaLabel} onChange={(e) => setDraft({ ...draft, ctaLabel: e.target.value })} placeholder="Shop now" /></label>
              <label className={labelCls}>Link<input className={inputCls} value={draft.linkUrl} onChange={(e) => setDraft({ ...draft, linkUrl: e.target.value })} placeholder="/sale or /collections/festive" /></label>
              <label className={labelCls}>Placement<select className={inputCls} value={draft.placement} onChange={(e) => setDraft({ ...draft, placement: e.target.value as Draft["placement"] })}><option value="HOME_PROMO">Homepage promo row</option><option value="SALE_TOP">Sale page top</option></select></label>
              <label className={labelCls}>Order<input type="number" min={0} className={inputCls} value={draft.sortOrder} onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) || 0 })} /></label>
              <label className={labelCls}>Show from (optional)<input type="datetime-local" className={inputCls} value={draft.startsAt} onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })} /></label>
              <label className={labelCls}>Show until (optional)<input type="datetime-local" className={inputCls} value={draft.endsAt} onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })} /></label>
            </div>
            <label className="flex items-center gap-2 text-sm text-[#D6CFC4]"><input type="checkbox" className="accent-[#B99A68]" checked={draft.isActive} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />Active</label>
            <div className="flex gap-2">
              <button type="button" className={primaryBtn} disabled={busy || draft.title.trim().length < 2 || !draft.imageUrl} onClick={async () => { const body = { ...draft, startsAt: draft.startsAt ? new Date(draft.startsAt).toISOString() : null, endsAt: draft.endsAt ? new Date(draft.endsAt).toISOString() : null }; delete (body as { id?: string }).id; if (await run(draft.id ? `/api/admin/banners/${draft.id}` : "/api/admin/banners", draft.id ? "PATCH" : "POST", body)) setDraft(null); }}>Save banner</button>
              <button type="button" className={ghostBtn} onClick={() => setDraft(null)}>Cancel</button>
            </div>
          </div>
          <ImageField label="Banner image (wide, about 1600 × 600)" value={draft.imageUrl} onChange={(imageUrl) => setDraft({ ...draft, imageUrl })} />
        </section>
      )}
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {items.length === 0 && <p className="text-sm text-[#777168]">No banners yet.</p>}
        {items.map((b) => { const state = liveState(b); return (
          <article key={b.id} className="border border-[#B99A68]/20 bg-[#111110]">
            <img src={b.imageUrl} alt="" className="h-32 w-full object-cover" />
            <div className="space-y-1.5 p-4">
              <p className="font-display text-lg">{b.title}</p>
              <p className="text-xs text-[#A7A198]">{placementLabel[b.placement] ?? b.placement} · order {b.sortOrder} · <span className={state.tone}>{state.text}</span></p>
              <div className="flex gap-1.5 pt-1">
                <button type="button" className={ghostBtn} onClick={() => setDraft({ id: b.id, title: b.title, subtitle: b.subtitle ?? "", imageUrl: b.imageUrl, linkUrl: b.linkUrl ?? "", ctaLabel: b.ctaLabel ?? "", placement: (b.placement === "SALE_TOP" ? "SALE_TOP" : "HOME_PROMO"), sortOrder: b.sortOrder, isActive: b.isActive, startsAt: toLocal(b.startsAt), endsAt: toLocal(b.endsAt) })}>Edit</button>
                <button type="button" className={dangerBtn} disabled={busy} onClick={() => { if (window.confirm(`Delete banner "${b.title}"?`)) void run(`/api/admin/banners/${b.id}`, "DELETE"); }}>Delete</button>
              </div>
            </div>
          </article>
        ); })}
      </section>
    </div>
  );
}
