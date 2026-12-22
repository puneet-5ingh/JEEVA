"use client";

import { useCallback, useEffect, useState } from "react";

type Brand = { id: string; name: string; slug: string; logoUrl: string | null; isFeatured: boolean; productCount: number };
const input = "mt-2 w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2.5 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const primary = "bg-[#D9BD8D] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#090909] hover:bg-[#E8D8BD] disabled:opacity-40";
const ghost = "border border-[#B99A68]/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-[#E8D8BD] hover:bg-[#B99A68]/10 disabled:opacity-40";

export default function BrandsManager() {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [form, setForm] = useState<{ id?: string; name: string; logoUrl: string; isFeatured: boolean }>({ name: "", logoUrl: "", isFeatured: false });
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const result = await (await fetch("/api/admin/brands", { cache: "no-store" })).json();
    setBrands(result.brands ?? []);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function upload(file: File) {
    setUploading(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("mediaType", "IMAGE");
      const response = await fetch("/api/admin/media/upload", { method: "POST", body });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.url) throw new Error(result.error || "Upload failed.");
      setForm((f) => ({ ...f, logoUrl: result.url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function send(url: string, method: string, body?: unknown) {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not save.");
      setForm({ name: "", logoUrl: "", isFeatured: false });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  const shown = brands.filter((b) => b.name.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <div className="grid gap-6 xl:grid-cols-[22rem_1fr]">
      <section className="h-fit space-y-4 border border-[#B99A68]/25 bg-[#111110] p-5">
        <h2 className="font-display text-2xl">{form.id ? "Edit brand" : "New brand"}</h2>
        <label className="block text-[10px] uppercase tracking-[0.14em] text-[#A7A198]">Name<input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} /></label>
        <div>
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#A7A198]">Logo</p>
          <div className="mt-2 flex items-center gap-3">
            {form.logoUrl ? <img src={form.logoUrl} alt="" className="h-14 w-14 border border-white/10 bg-white object-contain" /> : <span className="flex h-14 w-14 items-center justify-center border border-dashed border-white/20 text-[10px] text-[#777168]">None</span>}
            <label className={`${ghost} cursor-pointer`}>{uploading ? "Uploading…" : "Upload"}<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} /></label>
            {form.logoUrl && <button type="button" className="text-xs text-red-300" onClick={() => setForm({ ...form, logoUrl: "" })}>Remove</button>}
          </div>
          <input className={input} value={form.logoUrl} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} placeholder="or paste an https image link" />
        </div>
        <label className="flex items-center gap-2 text-sm text-[#D6CFC4]"><input type="checkbox" className="accent-[#B99A68]" checked={form.isFeatured} onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })} />Featured brand</label>
        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
        <div className="flex gap-2">
          <button type="button" className={primary} disabled={busy || form.name.trim().length < 2} onClick={() => send(form.id ? `/api/admin/brands/${form.id}` : "/api/admin/brands", form.id ? "PATCH" : "POST", { name: form.name, logoUrl: form.logoUrl, isFeatured: form.isFeatured })}>{form.id ? "Save changes" : "Add brand"}</button>
          {form.id && <button type="button" className={ghost} onClick={() => setForm({ name: "", logoUrl: "", isFeatured: false })}>Cancel</button>}
        </div>
      </section>
      <section className="border border-[#B99A68]/20 bg-[#111110] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#A7A198]">{brands.length} brands · {brands.filter((b) => b.isFeatured).length} featured</p>
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search brands" className="w-60 border border-[#B99A68]/25 bg-[#090909] px-3 py-2 text-sm text-[#F5F0E7] outline-none" />
        </div>
        {shown.length === 0 ? <p className="mt-4 text-sm text-[#777168]">No brands yet.</p> : (
          <table className="mt-4 w-full text-left text-sm">
            <thead className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]"><tr className="border-b border-[#B99A68]/20"><th className="py-2 pr-3 font-normal">Sr. No.</th><th className="py-2 pr-3 font-normal">Brand</th><th className="py-2 pr-3 text-right font-normal">Products</th><th className="py-2 pr-3 font-normal">Featured</th><th className="py-2 font-normal">Actions</th></tr></thead>
            <tbody>
              {shown.map((b, i) => (
                <tr key={b.id} className="border-b border-white/5">
                  <td className="py-2.5 pr-3 tabular-nums text-[#777168]">{i + 1}</td>
                  <td className="py-2.5 pr-3"><span className="flex items-center gap-3">{b.logoUrl ? <img src={b.logoUrl} alt="" className="h-8 w-8 bg-white object-contain" /> : <span className="h-8 w-8 border border-white/10" />}{b.name}</span></td>
                  <td className="py-2.5 pr-3 text-right tabular-nums">{b.productCount}</td>
                  <td className="py-2.5 pr-3 text-xs">{b.isFeatured ? <span className="text-[#E7C990]">Featured</span> : "—"}</td>
                  <td className="py-2.5"><div className="flex gap-1.5">
                    <button type="button" className={ghost} onClick={() => setForm({ id: b.id, name: b.name, logoUrl: b.logoUrl ?? "", isFeatured: b.isFeatured })}>Edit</button>
                    <button type="button" className="border border-red-500/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-red-300 disabled:opacity-30" disabled={busy || b.productCount > 0} title={b.productCount > 0 ? "Used by products" : undefined} onClick={() => { if (window.confirm(`Delete brand "${b.name}"?`)) void send(`/api/admin/brands/${b.id}`, "DELETE"); }}>Delete</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
