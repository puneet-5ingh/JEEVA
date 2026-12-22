"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import ProductPicker, { type PickedProduct } from "@/components/admin/ProductPicker";
import ImageField from "@/components/admin/ImageField";
import { dangerBtn, ghostBtn, inputCls, labelCls, primaryBtn, sendJson } from "@/components/admin/admin-ui";

type Collection = { id: string; name: string; slug: string; description: string | null; imageUrl: string | null; isActive: boolean; isExclusive: boolean; sortOrder: number; products: PickedProduct[] };
type Draft = { id?: string; name: string; description: string; imageUrl: string; isActive: boolean; isExclusive: boolean; sortOrder: number; products: PickedProduct[] };
const blank: Draft = { name: "", description: "", imageUrl: "", isActive: true, isExclusive: false, sortOrder: 0, products: [] };

export default function CollectionsManager() {
  const [items, setItems] = useState<Collection[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => setItems((await (await fetch("/api/admin/collections", { cache: "no-store" })).json()).collections ?? []), []);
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
      <div className="flex items-center justify-between"><p className="text-sm text-[#A7A198]">{items.filter((c) => c.isActive).length} live · {items.length} in total. Each collection has its own page at /collections/its-name.</p>{!draft && <button type="button" className={primaryBtn} onClick={() => setDraft({ ...blank })}>+ New collection</button>}</div>
      {error && <p role="alert" className="border border-red-500/30 bg-red-950/20 p-3 text-sm text-red-300">{error}</p>}
      {draft && (
        <section className="space-y-5 border border-[#B99A68]/30 bg-[#111110] p-5">
          <h2 className="font-display text-2xl">{draft.id ? "Edit collection" : "New collection"}</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-4">
              <label className={labelCls}>Name<input className={inputCls} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Wedding Edit" /></label>
              <label className={labelCls}>Description<textarea className={inputCls} rows={3} value={draft.description} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></label>
              <div className="flex flex-wrap gap-5 text-sm text-[#D6CFC4]">
                <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#B99A68]" checked={draft.isActive} onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })} />Live on store</label>
                <label className="flex items-center gap-2"><input type="checkbox" className="accent-[#B99A68]" checked={draft.isExclusive} onChange={(e) => setDraft({ ...draft, isExclusive: e.target.checked })} />JEEVA exclusive</label>
                <label className="flex items-center gap-2">Order<input type="number" min={0} className="w-20 border border-[#B99A68]/25 bg-[#090909] px-2 py-1 text-sm" value={draft.sortOrder} onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) || 0 })} /></label>
              </div>
            </div>
            <ImageField label="Cover image" value={draft.imageUrl} onChange={(imageUrl) => setDraft({ ...draft, imageUrl })} />
          </div>
          <ProductPicker value={draft.products} onChange={(products) => setDraft({ ...draft, products })} />
          <div className="flex gap-2">
            <button type="button" className={primaryBtn} disabled={busy || draft.name.trim().length < 2} onClick={async () => { const body = { name: draft.name, description: draft.description, imageUrl: draft.imageUrl, isActive: draft.isActive, isExclusive: draft.isExclusive, sortOrder: draft.sortOrder, productIds: draft.products.map((p) => p.id) }; if (await run(draft.id ? `/api/admin/collections/${draft.id}` : "/api/admin/collections", draft.id ? "PATCH" : "POST", body)) setDraft(null); }}>Save collection</button>
            <button type="button" className={ghostBtn} onClick={() => setDraft(null)}>Cancel</button>
          </div>
        </section>
      )}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {items.length === 0 && <p className="text-sm text-[#777168]">No collections yet. Group products into curated edits such as Festive, Office wear or Under ₹999.</p>}
        {items.map((c) => (
          <article key={c.id} className="border border-[#B99A68]/20 bg-[#111110]">
            {c.imageUrl ? <img src={c.imageUrl} alt="" className="h-36 w-full object-cover" /> : <div className="h-36 bg-[#17140F]" />}
            <div className="space-y-2 p-4">
              <p className="font-display text-xl">{c.name}</p>
              <p className="text-xs text-[#A7A198]">{c.products.length} products · {c.isActive ? <span className="text-emerald-300">live</span> : "hidden"}{c.isExclusive ? " · exclusive" : ""}</p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                <button type="button" className={ghostBtn} onClick={() => setDraft({ id: c.id, name: c.name, description: c.description ?? "", imageUrl: c.imageUrl ?? "", isActive: c.isActive, isExclusive: c.isExclusive, sortOrder: c.sortOrder, products: c.products })}>Edit</button>
                {c.isActive && <Link href={`/collections/${c.slug}`} target="_blank" className={ghostBtn}>View</Link>}
                <button type="button" className={dangerBtn} disabled={busy} onClick={() => { if (window.confirm(`Delete collection "${c.name}"? Products are not deleted.`)) void run(`/api/admin/collections/${c.id}`, "DELETE"); }}>Delete</button>
              </div>
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
