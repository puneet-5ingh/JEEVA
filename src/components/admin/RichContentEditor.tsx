"use client";

import { useState } from "react";

/** Editor-side shape: every field is a string so inputs stay controlled. Converted on save. */
export type DraftBlock =
  | { type: "before_after"; title: string; beforeUrl: string; afterUrl: string; beforeLabel: string; afterLabel: string; caption: string }
  | { type: "feature"; imageUrl: string; title: string; text: string; imageSide: "left" | "right" }
  | { type: "highlights"; title: string; items: { title: string; text: string }[] }
  | { type: "image"; imageUrl: string; caption: string }
  | { type: "story"; title: string; text: string };

const LABELS: Record<DraftBlock["type"], { name: string; hint: string }> = {
  before_after: { name: "Before / After", hint: "Two photos with a slider, e.g. before and after ironing, wrinkle-free fabric, colour after wash." },
  feature: { name: "Feature with photo", hint: "One close-up photo with a short title and description, e.g. hand-stitched collar." },
  highlights: { name: "Highlight cards", hint: "2 to 4 short benefits, e.g. Breathable · Pre-washed · Made in India." },
  image: { name: "Lifestyle photo", hint: "A full-width photo of the product in use, with an optional caption." },
  story: { name: "Brand story", hint: "A few lines on how it is made, materials or the maker." },
};

export function emptyBlock(type: DraftBlock["type"]): DraftBlock {
  if (type === "before_after") return { type, title: "", beforeUrl: "", afterUrl: "", beforeLabel: "Before", afterLabel: "After", caption: "" };
  if (type === "feature") return { type, imageUrl: "", title: "", text: "", imageSide: "left" };
  if (type === "highlights") return { type, title: "", items: [{ title: "", text: "" }, { title: "", text: "" }, { title: "", text: "" }] };
  if (type === "image") return { type, imageUrl: "", caption: "" };
  return { type, title: "", text: "" };
}

/** Stored blocks (from the API) → editor drafts. */
export function toDrafts(raw: unknown): DraftBlock[] {
  if (!Array.isArray(raw)) return [];
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  return raw.flatMap((b): DraftBlock[] => {
    if (!b || typeof b !== "object") return [];
    const o = b as Record<string, unknown>;
    switch (o.type) {
      case "before_after": return [{ type: "before_after", title: s(o.title), beforeUrl: s(o.beforeUrl), afterUrl: s(o.afterUrl), beforeLabel: s(o.beforeLabel), afterLabel: s(o.afterLabel), caption: s(o.caption) }];
      case "feature": return [{ type: "feature", imageUrl: s(o.imageUrl), title: s(o.title), text: s(o.text), imageSide: o.imageSide === "right" ? "right" : "left" }];
      case "highlights": return [{ type: "highlights", title: s(o.title), items: Array.isArray(o.items) ? o.items.map((i) => ({ title: s((i as Record<string, unknown>)?.title), text: s((i as Record<string, unknown>)?.text) })) : [] }];
      case "image": return [{ type: "image", imageUrl: s(o.imageUrl), caption: s(o.caption) }];
      case "story": return [{ type: "story", title: s(o.title), text: s(o.text) }];
      default: return [];
    }
  });
}

/** Editor drafts → payload for the API (empty highlight rows are dropped). */
export function fromDrafts(blocks: DraftBlock[]) {
  return blocks.map((b) => (b.type === "highlights" ? { ...b, items: b.items.filter((i) => i.title.trim() || i.text.trim()) } : b));
}

const field = "mt-1 w-full border border-white/15 bg-black px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const small = "text-[10px] uppercase tracking-[0.16em] text-[#A7A198]";
const ghost = "border border-white/15 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.14em] text-[#A7A198] hover:border-[#B99A68]/60 hover:text-[#E7C990] disabled:opacity-30";

function ImageInput({ label, url, busy, locked, allowUrlInput, onUrl, onFile }: {
  label: string; url: string; busy: boolean; locked: boolean; allowUrlInput: boolean;
  onUrl: (url: string) => void; onFile: (file: File) => void;
}) {
  return (
    <div>
      <p className={small}>{label}</p>
      <div className="mt-1 flex items-center gap-3">
        <div className="h-20 w-16 shrink-0 overflow-hidden border border-white/15 bg-white/[0.03]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url ? <img src={url} alt="" className="h-full w-full object-cover" /> : null}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <label className={`${ghost} inline-block cursor-pointer ${locked ? "pointer-events-none opacity-40" : ""}`}>
            {busy ? "Uploading…" : url ? "Replace photo" : "Upload photo"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) onFile(file); }} />
          </label>
          {allowUrlInput && <input className={field} value={url} onChange={(event) => onUrl(event.target.value.trim())} placeholder="or paste an https:// image URL" />}
        </div>
      </div>
    </div>
  );
}

export default function RichContentEditor({ value, onChange, uploadUrl, allowUrlInput, disabled }: {
  value: DraftBlock[];
  onChange: (next: DraftBlock[]) => void;
  uploadUrl: string;
  allowUrlInput: boolean;
  disabled?: boolean;
}) {
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState("");

  const set = (index: number, patch: Partial<DraftBlock>) => onChange(value.map((b, i) => (i === index ? ({ ...b, ...patch } as DraftBlock) : b)));
  const move = (index: number, by: number) => {
    const next = [...value];
    const [item] = next.splice(index, 1);
    next.splice(index + by, 0, item!);
    onChange(next);
  };

  const imageProps = (key: string, url: string, apply: (url: string) => void) => ({
    url, busy: uploading === key, locked: Boolean(disabled || uploading), allowUrlInput,
    onUrl: apply, onFile: (file: File) => void upload(file, key, apply),
  });

  async function upload(file: File, key: string, apply: (url: string) => void) {
    setError("");
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024) { setError("Use a JPG, PNG or WebP photo up to 10 MB."); return; }
    setUploading(key);
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("mediaType", "IMAGE");
      const response = await fetch(uploadUrl, { method: "POST", body: data });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.url) throw new Error(result.error || "Photo upload failed.");
      apply(result.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Photo upload failed.");
    } finally {
      setUploading(null);
    }
  }

  return (
    <div className="space-y-4">
      {value.length === 0 && <p className="border border-dashed border-[#B99A68]/30 p-4 text-xs leading-5 text-[#8F887E]">No premium content yet. Add sections below to make the product page richer, like the detailed brand pages on large marketplaces. Everything here is optional.</p>}
      {value.map((block, index) => (
        <div key={index} className="border border-[#B99A68]/25 bg-[#0F0E0C] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#D9BD8D]">{index + 1}. {LABELS[block.type].name}</p>
            <div className="flex gap-1.5">
              <button type="button" className={ghost} disabled={disabled || index === 0} onClick={() => move(index, -1)} aria-label="Move up">↑</button>
              <button type="button" className={ghost} disabled={disabled || index === value.length - 1} onClick={() => move(index, 1)} aria-label="Move down">↓</button>
              <button type="button" className={`${ghost} hover:text-red-300`} disabled={disabled} onClick={() => onChange(value.filter((_, i) => i !== index))}>Remove</button>
            </div>
          </div>
          <p className="mb-3 text-[11px] leading-5 text-[#8F887E]">{LABELS[block.type].hint}</p>

          {block.type === "before_after" && (
            <div className="grid gap-4 md:grid-cols-2">
              <label className={`${small} md:col-span-2`}>Title (optional)<input className={field} maxLength={80} value={block.title} onChange={(e) => set(index, { title: e.target.value })} placeholder="See the difference" /></label>
              <ImageInput label="Before photo" {...imageProps(`${index}-before`, block.beforeUrl, (url) => set(index, { beforeUrl: url }))} />
              <ImageInput label="After photo" {...imageProps(`${index}-after`, block.afterUrl, (url) => set(index, { afterUrl: url }))} />
              <label className={small}>Before label<input className={field} maxLength={30} value={block.beforeLabel} onChange={(e) => set(index, { beforeLabel: e.target.value })} /></label>
              <label className={small}>After label<input className={field} maxLength={30} value={block.afterLabel} onChange={(e) => set(index, { afterLabel: e.target.value })} /></label>
              <label className={`${small} md:col-span-2`}>Caption (optional)<input className={field} maxLength={200} value={block.caption} onChange={(e) => set(index, { caption: e.target.value })} /></label>
            </div>
          )}

          {block.type === "feature" && (
            <div className="grid gap-4 md:grid-cols-[auto_1fr]">
              <ImageInput label="Photo" {...imageProps(`${index}-img`, block.imageUrl, (url) => set(index, { imageUrl: url }))} />
              <div className="space-y-3">
                <label className={`${small} block`}>Title<input className={field} maxLength={80} value={block.title} onChange={(e) => set(index, { title: e.target.value })} placeholder="Hand-finished collar" /></label>
                <label className={`${small} block`}>Description<textarea className={field} rows={3} maxLength={600} value={block.text} onChange={(e) => set(index, { text: e.target.value })} /></label>
                <label className={`${small} block`}>Photo side
                  <select className={field} value={block.imageSide} onChange={(e) => set(index, { imageSide: e.target.value === "right" ? "right" : "left" })}><option value="left">Photo on the left</option><option value="right">Photo on the right</option></select>
                </label>
              </div>
            </div>
          )}

          {block.type === "highlights" && (
            <div className="space-y-3">
              <label className={`${small} block`}>Section title (optional)<input className={field} maxLength={80} value={block.title} onChange={(e) => set(index, { title: e.target.value })} placeholder="Why you will love it" /></label>
              {block.items.map((item, i) => (
                <div key={i} className="grid gap-2 md:grid-cols-[1fr_2fr_auto]">
                  <input className={field} maxLength={60} value={item.title} placeholder={`Highlight ${i + 1}`} onChange={(e) => set(index, { items: block.items.map((it, j) => (j === i ? { ...it, title: e.target.value } : it)) })} />
                  <input className={field} maxLength={200} value={item.text} placeholder="One short line" onChange={(e) => set(index, { items: block.items.map((it, j) => (j === i ? { ...it, text: e.target.value } : it)) })} />
                  <button type="button" className={ghost} disabled={disabled || block.items.length <= 2} onClick={() => set(index, { items: block.items.filter((_, j) => j !== i) })}>✕</button>
                </div>
              ))}
              <button type="button" className={ghost} disabled={disabled || block.items.length >= 4} onClick={() => set(index, { items: [...block.items, { title: "", text: "" }] })}>+ Highlight</button>
            </div>
          )}

          {block.type === "image" && (
            <div className="space-y-3">
              <ImageInput label="Photo (wide photos look best)" {...imageProps(`${index}-img`, block.imageUrl, (url) => set(index, { imageUrl: url }))} />
              <label className={`${small} block`}>Caption (optional)<input className={field} maxLength={200} value={block.caption} onChange={(e) => set(index, { caption: e.target.value })} /></label>
            </div>
          )}

          {block.type === "story" && (
            <div className="space-y-3">
              <label className={`${small} block`}>Title (optional)<input className={field} maxLength={80} value={block.title} onChange={(e) => set(index, { title: e.target.value })} placeholder="Made in Jaipur" /></label>
              <label className={`${small} block`}>Story<textarea className={field} rows={4} maxLength={1200} value={block.text} onChange={(e) => set(index, { text: e.target.value })} /></label>
            </div>
          )}
        </div>
      ))}

      {error && <p role="alert" className="text-xs text-amber-300">{error}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <span className={small}>Add section:</span>
        {(Object.keys(LABELS) as DraftBlock["type"][]).map((type) => (
          <button key={type} type="button" disabled={disabled || value.length >= 8} onClick={() => onChange([...value, emptyBlock(type)])} className="border border-[#B99A68]/40 px-3 py-2 text-[10px] uppercase tracking-[0.14em] text-[#E7C990] hover:bg-[#B99A68]/10 disabled:opacity-40">+ {LABELS[type].name}</button>
        ))}
      </div>
      <p className="text-[10px] leading-5 text-[#777168]">Up to 8 sections. Phone numbers, emails, links and “contact me” text are not allowed. {allowUrlInput ? "" : "Only photos you upload here are accepted."}</p>
    </div>
  );
}
