"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Category = { id: string; name: string };
type VariantRow = { size: string; colorName: string; stock: string; lowStockThreshold: string };

const emptyVariant = (): VariantRow => ({ size: "", colorName: "", stock: "0", lowStockThreshold: "5" });
const field = "w-full border border-black/15 bg-[#F5F5F5] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const label = "mb-1 block text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]";

export default function SellerProductForm({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const [form, setForm] = useState({ title: "", description: "", categoryId: categories[0]?.id ?? "", gender: "UNISEX", price: "", sellerCostPrice: "", weightGrams: "400" });
  const [variants, setVariants] = useState<VariantRow[]>([emptyVariant()]);
  const [images, setImages] = useState<{ url: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  function update(key: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [key]: value }));
  }
  function updateVariant(index: number, key: keyof VariantRow, value: string) {
    setVariants((current) => current.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  }

  async function uploadImages(files: FileList | null) {
    if (!files || !files.length) return;
    const room = 10 - images.length;
    if (room <= 0) {
      setResult({ ok: false, text: "You can add up to 10 images per product." });
      return;
    }
    setUploading(true);
    setResult(null);
    const added: { url: string }[] = [];
    for (const file of Array.from(files).slice(0, room)) {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/seller/media/upload", { method: "POST", body });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setResult({ ok: false, text: data.error ?? "Image upload failed." });
        break;
      }
      added.push({ url: data.url });
    }
    setImages((current) => [...current, ...added]);
    setUploading(false);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setResult(null);
    const payload = {
      ...form,
      price: Number(form.price),
      sellerCostPrice: Number(form.sellerCostPrice),
      weightGrams: Number(form.weightGrams),
      media: images,
      variants: variants.map((row) => ({
        size: row.size || null,
        colorName: row.colorName || null,
        stock: Number(row.stock),
        lowStockThreshold: Number(row.lowStockThreshold),
      })),
    };
    const response = await fetch("/api/seller/products", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
    const body = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setResult({ ok: false, text: body.error ?? "Product could not be submitted." });
      return;
    }
    setResult({ ok: true, text: body.message ?? "Product submitted." });
    setForm((current) => ({ ...current, title: "", description: "", price: "", sellerCostPrice: "" }));
    setVariants([emptyVariant()]);
    setImages([]);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2"><label className={label}>Product title</label><input required minLength={3} maxLength={180} value={form.title} onChange={(e) => update("title", e.target.value)} className={field} /></div>
        <div className="md:col-span-2"><label className={label}>Description</label><textarea required minLength={20} maxLength={10000} rows={4} value={form.description} onChange={(e) => update("description", e.target.value)} className={field} /></div>
        <div><label className={label}>Category</label><select required value={form.categoryId} onChange={(e) => update("categoryId", e.target.value)} className={field}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div><label className={label}>Gender</label><select value={form.gender} onChange={(e) => update("gender", e.target.value)} className={field}><option value="UNISEX">Unisex</option><option value="MEN">Men</option><option value="WOMEN">Women</option></select></div>
        <div><label className={label}>Selling price (₹)</label><input required type="number" min={1} step="0.01" value={form.price} onChange={(e) => update("price", e.target.value)} className={field} /></div>
        <div><label className={label}>Your cost price (₹)</label><input required type="number" min={1} step="0.01" value={form.sellerCostPrice} onChange={(e) => update("sellerCostPrice", e.target.value)} className={field} /></div>
        <div><label className={label}>Weight (grams)</label><input required type="number" min={1} max={100000} value={form.weightGrams} onChange={(e) => update("weightGrams", e.target.value)} className={field} /></div>
      </div>

      <div>
        <p className={label}>Product photos (1 to 10, JPG, PNG or WebP, up to 10 MB each)</p>
        <div className="flex flex-wrap gap-3">
          {images.map((image, index) => (
            <div key={image.url} className="relative h-24 w-20 border border-black/15">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.url} alt={`Photo ${index + 1}`} className="h-full w-full object-cover" />
              <button type="button" onClick={() => setImages((current) => current.filter((_, i) => i !== index))} className="absolute right-1 top-1 bg-black/70 px-1.5 text-[10px] text-white">✕</button>
            </div>
          ))}
          <label className={`flex h-24 w-20 cursor-pointer items-center justify-center border border-dashed border-[#0A0A0A]/50 text-center text-[10px] uppercase tracking-wider text-[#0A0A0A] ${uploading || images.length >= 10 ? "pointer-events-none opacity-40" : ""}`}>
            {uploading ? "Uploading…" : "+ Add"}
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => { uploadImages(e.target.files); e.target.value = ""; }} />
          </label>
        </div>
      </div>

      <div>
        <p className={label}>Variants and stock</p>
        <div className="space-y-2">
          {variants.map((row, index) => (
            <div key={index} className="grid grid-cols-2 gap-2 md:grid-cols-[1fr_1fr_120px_140px_auto]">
              <input placeholder="Size" value={row.size} onChange={(e) => updateVariant(index, "size", e.target.value)} className={field} />
              <input placeholder="Colour" value={row.colorName} onChange={(e) => updateVariant(index, "colorName", e.target.value)} className={field} />
              <input type="number" min={0} placeholder="Stock" value={row.stock} onChange={(e) => updateVariant(index, "stock", e.target.value)} className={field} />
              <input type="number" min={0} placeholder="Low-stock alert" value={row.lowStockThreshold} onChange={(e) => updateVariant(index, "lowStockThreshold", e.target.value)} className={field} />
              <button type="button" disabled={variants.length === 1} onClick={() => setVariants((current) => current.filter((_, i) => i !== index))} className="border border-black/15 px-3 text-[10px] uppercase tracking-wider text-[#5C5C5C] disabled:opacity-30">Remove</button>
            </div>
          ))}
        </div>
        <button type="button" disabled={variants.length >= 50} onClick={() => setVariants((current) => [...current, emptyVariant()])} className="mt-3 border border-[#0A0A0A]/40 px-3 py-2 text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A] disabled:opacity-40">+ Add variant</button>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" disabled={busy || uploading || images.length === 0} className="bg-[#0A0A0A] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white disabled:opacity-50">{busy ? "Submitting…" : "Submit for approval"}</button>
        {result && <p className={`text-xs ${result.ok ? "text-emerald-800" : "text-amber-800"}`}>{result.text}</p>}
      </div>
      <p className="text-[10px] text-[#8A8A8A]">Your product goes live only after JEEVA approves it. At least one photo is required.</p>
    </form>
  );
}
