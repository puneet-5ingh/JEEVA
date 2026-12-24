"use client";

import { useState, type ReactNode } from "react";
import FeatureIcon, { FEATURE_ICON_LABELS } from "@/components/shop/FeatureIcon";
import { FEATURE_ICONS, type FeatureIconKey } from "@/lib/rich-content";

/** Editor-side shape: every field is a string (or list of strings) so inputs stay controlled. Converted on save. */
type Pair = { title: string; text: string };
export type DraftBlock =
  | { type: "badges"; items: string[] }
  | { type: "icons"; items: { icon: FeatureIconKey; label: string }[] }
  | { type: "checklist"; title: string; items: string[] }
  | { type: "offer"; text: string }
  | { type: "pack_cards"; title: string }
  | { type: "accordion"; items: Pair[] }
  | { type: "before_after"; nav: string; title: string; beforeUrl: string; afterUrl: string; beforeLabel: string; afterLabel: string; caption: string }
  | { type: "feature"; nav: string; eyebrow: string; imageUrl: string; title: string; text: string; bullets: string[]; imageSide: "left" | "right" }
  | { type: "highlights"; nav: string; title: string; items: Pair[] }
  | { type: "image"; nav: string; imageUrl: string; caption: string }
  | { type: "story"; nav: string; title: string; text: string }
  | { type: "videos"; nav: string; title: string; urls: string[] }
  | { type: "comparison"; nav: string; title: string; ourLabel: string; otherLabel: string; rows: { label: string; ours: string; theirs: string }[] }
  | { type: "steps"; nav: string; eyebrow: string; title: string; intro: string; items: Pair[] }
  | { type: "faq"; nav: string; title: string; items: { q: string; a: string }[] }
  | { type: "cta"; nav: string; eyebrow: string; title: string; text: string; buttonLabel: string };
type BlockType = DraftBlock["type"];

const BUYBOX: BlockType[] = ["badges", "icons", "checklist", "offer", "pack_cards", "accordion"];
const BELOW: BlockType[] = ["before_after", "feature", "highlights", "image", "story", "videos", "comparison", "steps", "faq", "cta"];
const SINGLE: BlockType[] = ["badges", "icons", "checklist", "offer", "pack_cards"];
const MAX_BLOCKS = 20;

const LABELS: Record<BlockType, { name: string; hint: string }> = {
  badges: { name: "Badges", hint: "Up to 3 short tags shown above the title, e.g. 100% Mulberry Silk · 22 Momme." },
  icons: { name: "Icon row", hint: "2 to 6 icons with a short label under the title, e.g. Gentle on skin · Machine washable · Gift-ready box." },
  checklist: { name: "Tick checklist", hint: "Up to 8 short points with ticks, e.g. Reduces frizz and tangles." },
  offer: { name: "Offer strip", hint: "One line just above Add to bag, e.g. Free shipping + extra 10% off on prepaid orders. Only promise what checkout really gives." },
  pack_cards: { name: "Pack cards", hint: "Shows the sizes as price cards instead of buttons, for packs like Set of 2 / Set of 4. Name the sizes in Variants accordingly." },
  accordion: { name: "Collapsible sections", hint: "Sections that open under the buy button, e.g. Details & care · Shipping & delivery · What's in the box." },
  before_after: { name: "Before / After", hint: "Two photos with a slider, e.g. before and after ironing, frizz before and after." },
  feature: { name: "Feature with photo", hint: "A photo with a small label, heading, text and ticks, e.g. Your hair, smoother by morning." },
  highlights: { name: "Highlight cards", hint: "2 to 4 short benefits, e.g. Breathable · Pre-washed · Made in India." },
  image: { name: "Lifestyle photo", hint: "A full-width photo of the product in use, with an optional caption." },
  story: { name: "Brand story", hint: "A few lines on how it is made, materials or the maker." },
  videos: { name: "Video reel", hint: "“See it in action”: up to 6 short vertical videos that play on their own, muted." },
  comparison: { name: "Comparison table", hint: "Your product against the usual alternative, row by row, e.g. Mulberry silk vs cotton." },
  steps: { name: "Steps", hint: "Numbered steps, e.g. care: Wash gently · Use a mesh bag · Air dry flat." },
  faq: { name: "FAQ", hint: "Questions and answers about this product." },
  cta: { name: "Closing banner", hint: "A big banner at the end with a button that takes the shopper back to Add to bag." },
};

export function emptyBlock(type: BlockType): DraftBlock {
  switch (type) {
    case "badges": return { type, items: ["", ""] };
    case "icons": return { type, items: [{ icon: "heart", label: "" }, { icon: "sparkle", label: "" }, { icon: "wash", label: "" }] };
    case "checklist": return { type, title: "", items: ["", "", ""] };
    case "offer": return { type, text: "" };
    case "pack_cards": return { type, title: "Choose your pack" };
    case "accordion": return { type, items: [{ title: "Details & care", text: "" }, { title: "Shipping & delivery", text: "" }] };
    case "before_after": return { type, nav: "", title: "", beforeUrl: "", afterUrl: "", beforeLabel: "Before", afterLabel: "After", caption: "" };
    case "feature": return { type, nav: "", eyebrow: "", imageUrl: "", title: "", text: "", bullets: ["", ""], imageSide: "left" };
    case "highlights": return { type, nav: "", title: "", items: [{ title: "", text: "" }, { title: "", text: "" }, { title: "", text: "" }] };
    case "image": return { type, nav: "", imageUrl: "", caption: "" };
    case "story": return { type, nav: "", title: "", text: "" };
    case "videos": return { type, nav: "", title: "See it in action", urls: [] };
    case "comparison": return { type, nav: "Why us", title: "", ourLabel: "", otherLabel: "", rows: [{ label: "", ours: "", theirs: "" }, { label: "", ours: "", theirs: "" }, { label: "", ours: "", theirs: "" }] };
    case "steps": return { type, nav: "Care", eyebrow: "", title: "", intro: "", items: [{ title: "", text: "" }, { title: "", text: "" }, { title: "", text: "" }] };
    case "faq": return { type, nav: "FAQ", title: "Quick answers", items: [{ q: "", a: "" }, { q: "", a: "" }] };
    case "cta": return { type, nav: "", eyebrow: "", title: "", text: "", buttonLabel: "Shop now" };
  }
}

/** One click: the layout of a premium brand page, ready to fill in. */
const FULL_LAYOUT: BlockType[] = ["badges", "icons", "checklist", "accordion", "feature", "comparison", "steps", "faq", "cta"];

const s = (v: unknown) => (typeof v === "string" ? v : "");
const list = (v: unknown) => (Array.isArray(v) ? v : []);
const rec = (v: unknown) => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

/** Stored blocks (from the API) → editor drafts. */
export function toDrafts(raw: unknown): DraftBlock[] {
  return list(raw).flatMap((b): DraftBlock[] => {
    const o = rec(b);
    const nav = s(o.nav);
    switch (o.type) {
      case "badges": return [{ type: "badges", items: list(o.items).map(s) }];
      case "icons": return [{ type: "icons", items: list(o.items).map((i) => ({ icon: (FEATURE_ICONS as readonly string[]).includes(s(rec(i).icon)) ? (s(rec(i).icon) as FeatureIconKey) : "check", label: s(rec(i).label) })) }];
      case "checklist": return [{ type: "checklist", title: s(o.title), items: list(o.items).map(s) }];
      case "offer": return [{ type: "offer", text: s(o.text) }];
      case "pack_cards": return [{ type: "pack_cards", title: s(o.title) }];
      case "accordion": return [{ type: "accordion", items: list(o.items).map((i) => ({ title: s(rec(i).title), text: s(rec(i).text) })) }];
      case "before_after": return [{ type: "before_after", nav, title: s(o.title), beforeUrl: s(o.beforeUrl), afterUrl: s(o.afterUrl), beforeLabel: s(o.beforeLabel), afterLabel: s(o.afterLabel), caption: s(o.caption) }];
      case "feature": return [{ type: "feature", nav, eyebrow: s(o.eyebrow), imageUrl: s(o.imageUrl), title: s(o.title), text: s(o.text), bullets: list(o.bullets).map(s), imageSide: o.imageSide === "right" ? "right" : "left" }];
      case "highlights": return [{ type: "highlights", nav, title: s(o.title), items: list(o.items).map((i) => ({ title: s(rec(i).title), text: s(rec(i).text) })) }];
      case "image": return [{ type: "image", nav, imageUrl: s(o.imageUrl), caption: s(o.caption) }];
      case "story": return [{ type: "story", nav, title: s(o.title), text: s(o.text) }];
      case "videos": return [{ type: "videos", nav, title: s(o.title), urls: list(o.urls).map(s) }];
      case "comparison": return [{ type: "comparison", nav, title: s(o.title), ourLabel: s(o.ourLabel), otherLabel: s(o.otherLabel), rows: list(o.rows).map((r) => ({ label: s(rec(r).label), ours: s(rec(r).ours), theirs: s(rec(r).theirs) })) }];
      case "steps": return [{ type: "steps", nav, eyebrow: s(o.eyebrow), title: s(o.title), intro: s(o.intro), items: list(o.items).map((i) => ({ title: s(rec(i).title), text: s(rec(i).text) })) }];
      case "faq": return [{ type: "faq", nav, title: s(o.title), items: list(o.items).map((i) => ({ q: s(rec(i).q), a: s(rec(i).a) })) }];
      case "cta": return [{ type: "cta", nav, eyebrow: s(o.eyebrow), title: s(o.title), text: s(o.text), buttonLabel: s(o.buttonLabel) || "Shop now" }];
      default: return [];
    }
  });
}

/** Editor drafts → payload for the API (empty rows are dropped). */
export function fromDrafts(blocks: DraftBlock[]) {
  const filled = (v: string) => v.trim().length > 0;
  return blocks.map((b) => {
    switch (b.type) {
      case "badges": return { ...b, items: b.items.filter(filled) };
      case "icons": return { ...b, items: b.items.filter((i) => filled(i.label)) };
      case "checklist": return { ...b, items: b.items.filter(filled) };
      case "accordion": return { ...b, items: b.items.filter((i) => filled(i.title) || filled(i.text)) };
      case "feature": return { ...b, bullets: b.bullets.filter(filled) };
      case "highlights": return { ...b, items: b.items.filter((i) => filled(i.title) || filled(i.text)) };
      case "videos": return { ...b, urls: b.urls.filter(filled) };
      case "comparison": return { ...b, rows: b.rows.filter((r) => filled(r.label) || filled(r.ours) || filled(r.theirs)) };
      case "steps": return { ...b, items: b.items.filter((i) => filled(i.title) || filled(i.text)) };
      case "faq": return { ...b, items: b.items.filter((i) => filled(i.q) || filled(i.a)) };
      default: return b;
    }
  });
}

const field = "mt-1 w-full border border-black/15 bg-[#F5F5F5] px-3 py-2 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const small = "text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]";
const ghost = "border border-black/15 px-2.5 py-1.5 text-[10px] uppercase tracking-[0.14em] text-[#5C5C5C] hover:border-[#0A0A0A]/60 hover:text-[#0A0A0A] disabled:opacity-30";

function ImageInput({ label, url, busy, locked, allowUrlInput, onUrl, onFile }: {
  label: string; url: string; busy: boolean; locked: boolean; allowUrlInput: boolean;
  onUrl: (url: string) => void; onFile: (file: File) => void;
}) {
  return (
    <div>
      <p className={small}>{label}</p>
      <div className="mt-1 flex items-center gap-3">
        <div className="h-20 w-16 shrink-0 overflow-hidden border border-black/15 bg-black/[0.03]">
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

/** Repeating rows (add / remove) for list fields. */
function Rows<T>({ rows, min = 0, max, addLabel, disabled, onChange, blank, render }: {
  rows: T[]; min?: number; max: number; addLabel: string; disabled?: boolean;
  onChange: (rows: T[]) => void; blank: () => T; render: (row: T, update: (row: T) => void, index: number) => ReactNode;
}) {
  return (
    <div className="space-y-2">
      {rows.map((row, index) => (
        <div key={index} className="flex items-start gap-2">
          <div className="min-w-0 flex-1">{render(row, (next) => onChange(rows.map((r, i) => (i === index ? next : r))), index)}</div>
          <button type="button" className={`${ghost} mt-1`} disabled={disabled || rows.length <= min} onClick={() => onChange(rows.filter((_, i) => i !== index))} aria-label="Remove row">✕</button>
        </div>
      ))}
      <button type="button" className={ghost} disabled={disabled || rows.length >= max} onClick={() => onChange([...rows, blank()])}>{addLabel}</button>
    </div>
  );
}

const Text = ({ label, value, max, onChange, placeholder, area = false, className = "" }: { label: string; value: string; max: number; onChange: (v: string) => void; placeholder?: string; area?: boolean; className?: string }) => (
  <label className={`${small} block ${className}`}>
    {label}
    {area
      ? <textarea className={field} rows={3} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      : <input className={field} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
  </label>
);

export default function RichContentEditor({ value, onChange, uploadUrl, allowUrlInput, allowVideos = false, disabled }: {
  value: DraftBlock[];
  onChange: (next: DraftBlock[]) => void;
  uploadUrl: string;
  allowUrlInput: boolean;
  /** Owner only: video reel section and video uploads. */
  allowVideos?: boolean;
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
  const present = (type: BlockType) => value.some((b) => b.type === type);
  const canAdd = (type: BlockType) => !disabled && value.length < MAX_BLOCKS && !(SINGLE.includes(type) && present(type)) && (type !== "videos" || allowVideos);

  const imageProps = (key: string, url: string, apply: (url: string) => void) => ({
    url, busy: uploading === key, locked: Boolean(disabled || uploading), allowUrlInput,
    onUrl: apply, onFile: (file: File) => void upload(file, key, "IMAGE", apply),
  });

  async function upload(file: File, key: string, kind: "IMAGE" | "VIDEO", apply: (url: string) => void) {
    setError("");
    if (kind === "IMAGE" && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 10 * 1024 * 1024)) { setError("Use a JPG, PNG or WebP photo up to 10 MB."); return; }
    if (kind === "VIDEO" && (!["video/mp4", "video/webm", "video/quicktime"].includes(file.type) || file.size > 100 * 1024 * 1024)) { setError("Use an MP4, WebM or MOV video up to 100 MB."); return; }
    setUploading(key);
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("mediaType", kind);
      const response = await fetch(uploadUrl, { method: "POST", body: data });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.url) throw new Error(result.error || "Upload failed.");
      apply(result.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(null);
    }
  }

  const navField = (index: number, block: Extract<DraftBlock, { nav: string }>) => (
    <Text label="Menu label (optional, adds this section to the sticky menu)" value={block.nav} max={24} onChange={(v) => set(index, { nav: v })} placeholder="e.g. Your skin" />
  );

  const addButtons = (types: BlockType[]) => types.filter((type) => type !== "videos" || allowVideos).map((type) => (
    <button key={type} type="button" disabled={!canAdd(type)} title={LABELS[type].hint} onClick={() => onChange([...value, emptyBlock(type)])} className="border border-[#0A0A0A]/40 px-3 py-2 text-[10px] uppercase tracking-[0.14em] text-[#0A0A0A] hover:bg-[#0A0A0A]/10 disabled:opacity-30">
      + {LABELS[type].name}
    </button>
  ));

  return (
    <div className="space-y-4">
      {value.length === 0 && (
        <div className="border border-dashed border-[#0A0A0A]/30 p-4 text-xs leading-5 text-[#5C5C5C]">
          <p>No premium content yet. Add sections below, or start from the full premium layout (badges, icon row, checklist, collapsible sections, feature, comparison, steps, FAQ and closing banner) and fill it in. Empty sections must be filled in or removed before saving.</p>
          <button type="button" disabled={disabled} onClick={() => onChange(FULL_LAYOUT.map(emptyBlock))} className="mt-3 bg-[#0A0A0A] px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#FFFFFF] hover:bg-[#0A0A0A] disabled:opacity-40">Start with the full premium layout</button>
        </div>
      )}
      {value.map((block, index) => (
        <div key={index} className="border border-[#0A0A0A]/25 bg-[#FFFFFF] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-[.18em] text-[#0A0A0A]">
              {index + 1}. {LABELS[block.type].name}
              <span className="ml-2 border border-black/10 px-1.5 py-0.5 text-[9px] font-normal tracking-[0.12em] text-[#5C5C5C]">{BUYBOX.includes(block.type) ? "Next to Add to bag" : "Below the product"}</span>
            </p>
            <div className="flex gap-1.5">
              <button type="button" className={ghost} disabled={disabled || index === 0} onClick={() => move(index, -1)} aria-label="Move up">↑</button>
              <button type="button" className={ghost} disabled={disabled || index === value.length - 1} onClick={() => move(index, 1)} aria-label="Move down">↓</button>
              <button type="button" className={`${ghost} hover:text-red-800`} disabled={disabled} onClick={() => onChange(value.filter((_, i) => i !== index))}>Remove</button>
            </div>
          </div>
          <p className="mb-3 text-[11px] leading-5 text-[#5C5C5C]">{LABELS[block.type].hint}</p>

          {block.type === "badges" && (
            <Rows rows={block.items} min={1} max={3} addLabel="+ Badge" disabled={disabled} blank={() => ""} onChange={(items) => set(index, { items })}
              render={(item, update, i) => <input className={field} maxLength={40} value={item} placeholder={`Badge ${i + 1}, e.g. 100% Mulberry Silk`} onChange={(e) => update(e.target.value)} />} />
          )}

          {block.type === "icons" && (
            <Rows rows={block.items} min={2} max={6} addLabel="+ Icon" disabled={disabled} blank={() => ({ icon: "check" as FeatureIconKey, label: "" })} onChange={(items) => set(index, { items })}
              render={(item, update) => (
                <div className="flex items-center gap-2">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#0A0A0A]/15 text-[#0A0A0A]"><FeatureIcon name={item.icon} className="h-4 w-4" /></span>
                  <select className={`${field} mt-0 w-40`} value={item.icon} onChange={(e) => update({ ...item, icon: e.target.value as FeatureIconKey })} aria-label="Icon">
                    {FEATURE_ICONS.map((icon) => <option key={icon} value={icon}>{FEATURE_ICON_LABELS[icon]}</option>)}
                  </select>
                  <input className={`${field} mt-0`} maxLength={32} value={item.label} placeholder="Label, e.g. Gentle on skin" onChange={(e) => update({ ...item, label: e.target.value })} />
                </div>
              )} />
          )}

          {block.type === "checklist" && (
            <div className="space-y-3">
              <Text label="Title (optional)" value={block.title} max={60} onChange={(v) => set(index, { title: v })} placeholder="Why you'll love it" />
              <Rows rows={block.items} min={1} max={8} addLabel="+ Line" disabled={disabled} blank={() => ""} onChange={(items) => set(index, { items })}
                render={(item, update, i) => <input className={field} maxLength={100} value={item} placeholder={`Point ${i + 1}`} onChange={(e) => update(e.target.value)} />} />
            </div>
          )}

          {block.type === "offer" && <Text label="Offer text" value={block.text} max={140} onChange={(v) => set(index, { text: v })} placeholder="Free shipping + extra 10% off on prepaid orders" />}

          {block.type === "pack_cards" && <Text label="Heading above the cards" value={block.title} max={40} onChange={(v) => set(index, { title: v })} placeholder="Choose your pack" />}

          {block.type === "accordion" && (
            <Rows rows={block.items} min={1} max={6} addLabel="+ Section" disabled={disabled} blank={() => ({ title: "", text: "" })} onChange={(items) => set(index, { items })}
              render={(item, update) => (
                <div className="space-y-2">
                  <input className={field} maxLength={60} value={item.title} placeholder="Section title, e.g. Details & care" onChange={(e) => update({ ...item, title: e.target.value })} />
                  <textarea className={field} rows={3} maxLength={2000} value={item.text} placeholder="What the shopper sees when they open it" onChange={(e) => update({ ...item, text: e.target.value })} />
                </div>
              )} />
          )}

          {block.type === "before_after" && (
            <div className="grid gap-4 md:grid-cols-2">
              <Text className="md:col-span-2" label="Title (optional)" value={block.title} max={80} onChange={(v) => set(index, { title: v })} placeholder="See the difference" />
              <ImageInput label="Before photo" {...imageProps(`${index}-before`, block.beforeUrl, (url) => set(index, { beforeUrl: url }))} />
              <ImageInput label="After photo" {...imageProps(`${index}-after`, block.afterUrl, (url) => set(index, { afterUrl: url }))} />
              <Text label="Before label" value={block.beforeLabel} max={30} onChange={(v) => set(index, { beforeLabel: v })} />
              <Text label="After label" value={block.afterLabel} max={30} onChange={(v) => set(index, { afterLabel: v })} />
              <Text className="md:col-span-2" label="Caption (optional)" value={block.caption} max={200} onChange={(v) => set(index, { caption: v })} />
              <div className="md:col-span-2">{navField(index, block)}</div>
            </div>
          )}

          {block.type === "feature" && (
            <div className="grid gap-4 md:grid-cols-[auto_1fr]">
              <ImageInput label="Photo" {...imageProps(`${index}-img`, block.imageUrl, (url) => set(index, { imageUrl: url }))} />
              <div className="space-y-3">
                <Text label="Small label above the heading (optional)" value={block.eyebrow} max={40} onChange={(v) => set(index, { eyebrow: v })} placeholder="Keep your night routine working" />
                <Text label="Heading" value={block.title} max={80} onChange={(v) => set(index, { title: v })} placeholder="Your skincare belongs on your skin" />
                <Text label="Text" area value={block.text} max={600} onChange={(v) => set(index, { text: v })} />
                <p className={small}>Ticks (optional)</p>
                <Rows rows={block.bullets} max={5} addLabel="+ Tick" disabled={disabled} blank={() => ""} onChange={(bullets) => set(index, { bullets })}
                  render={(item, update) => <input className={field} maxLength={100} value={item} placeholder="e.g. Low-absorbent silk" onChange={(e) => update(e.target.value)} />} />
                <label className={`${small} block`}>Photo side
                  <select className={field} value={block.imageSide} onChange={(e) => set(index, { imageSide: e.target.value === "right" ? "right" : "left" })}><option value="left">Photo on the left</option><option value="right">Photo on the right</option></select>
                </label>
                {navField(index, block)}
              </div>
            </div>
          )}

          {block.type === "highlights" && (
            <div className="space-y-3">
              <Text label="Section title (optional)" value={block.title} max={80} onChange={(v) => set(index, { title: v })} placeholder="Why you will love it" />
              <Rows rows={block.items} min={2} max={4} addLabel="+ Highlight" disabled={disabled} blank={() => ({ title: "", text: "" })} onChange={(items) => set(index, { items })}
                render={(item, update, i) => (
                  <div className="grid gap-2 md:grid-cols-[1fr_2fr]">
                    <input className={field} maxLength={60} value={item.title} placeholder={`Highlight ${i + 1}`} onChange={(e) => update({ ...item, title: e.target.value })} />
                    <input className={field} maxLength={200} value={item.text} placeholder="One short line" onChange={(e) => update({ ...item, text: e.target.value })} />
                  </div>
                )} />
              {navField(index, block)}
            </div>
          )}

          {block.type === "image" && (
            <div className="space-y-3">
              <ImageInput label="Photo (wide photos look best)" {...imageProps(`${index}-img`, block.imageUrl, (url) => set(index, { imageUrl: url }))} />
              <Text label="Caption (optional)" value={block.caption} max={200} onChange={(v) => set(index, { caption: v })} />
              {navField(index, block)}
            </div>
          )}

          {block.type === "story" && (
            <div className="space-y-3">
              <Text label="Title (optional)" value={block.title} max={80} onChange={(v) => set(index, { title: v })} placeholder="Made in Jaipur" />
              <Text label="Story" area value={block.text} max={1200} onChange={(v) => set(index, { text: v })} />
              {navField(index, block)}
            </div>
          )}

          {block.type === "videos" && (
            <div className="space-y-3">
              <Text label="Title" value={block.title} max={60} onChange={(v) => set(index, { title: v })} placeholder="See it in action" />
              <div className="flex flex-wrap gap-3">
                {block.urls.map((url, i) => (
                  <div key={url + i} className="relative h-32 w-20 overflow-hidden border border-black/15 bg-[#F5F5F5]">
                    <video src={url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                    <button type="button" className="absolute right-1 top-1 bg-black/70 px-1.5 text-xs text-white" disabled={disabled} onClick={() => set(index, { urls: block.urls.filter((_, j) => j !== i) })} aria-label="Remove video">✕</button>
                  </div>
                ))}
              </div>
              <label className={`${ghost} inline-block cursor-pointer ${disabled || uploading || block.urls.length >= 6 ? "pointer-events-none opacity-40" : ""}`}>
                {uploading === `${index}-video` ? "Uploading video…" : "+ Upload video"}
                <input type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) void upload(file, `${index}-video`, "VIDEO", (url) => set(index, { urls: [...block.urls, url] })); }} />
              </label>
              <p className="text-[10px] text-[#8A8A8A]">Short vertical clips (9:16) work best. Up to 6 videos, 100 MB each.</p>
              {navField(index, block)}
            </div>
          )}

          {block.type === "comparison" && (
            <div className="space-y-3">
              <Text label="Title" value={block.title} max={80} onChange={(v) => set(index, { title: v })} placeholder="Not all pillow covers are the same" />
              <div className="grid gap-3 md:grid-cols-2">
                <Text label="Your column" value={block.ourLabel} max={30} onChange={(v) => set(index, { ourLabel: v })} placeholder="100% Mulberry silk" />
                <Text label="Other column" value={block.otherLabel} max={30} onChange={(v) => set(index, { otherLabel: v })} placeholder="Cotton / polyester" />
              </div>
              <Rows rows={block.rows} min={2} max={8} addLabel="+ Row" disabled={disabled} blank={() => ({ label: "", ours: "", theirs: "" })} onChange={(rows) => set(index, { rows })}
                render={(row, update) => (
                  <div className="grid gap-2 md:grid-cols-[1fr_1.4fr_1.4fr]">
                    <input className={field} maxLength={40} value={row.label} placeholder="Row, e.g. Frizz control" onChange={(e) => update({ ...row, label: e.target.value })} />
                    <input className={field} maxLength={80} value={row.ours} placeholder="✓ Your side" onChange={(e) => update({ ...row, ours: e.target.value })} />
                    <input className={field} maxLength={80} value={row.theirs} placeholder="✕ Their side" onChange={(e) => update({ ...row, theirs: e.target.value })} />
                  </div>
                )} />
              <p className="text-[10px] text-[#8A8A8A]">Compare with a type of product (e.g. cotton), never a named brand, and keep every claim true.</p>
              {navField(index, block)}
            </div>
          )}

          {block.type === "steps" && (
            <div className="space-y-3">
              <div className="grid gap-3 md:grid-cols-2">
                <Text label="Small label (optional)" value={block.eyebrow} max={40} onChange={(v) => set(index, { eyebrow: v })} placeholder="A little care goes a long way" />
                <Text label="Heading" value={block.title} max={80} onChange={(v) => set(index, { title: v })} placeholder="Silk care, made simple" />
              </div>
              <Text label="Intro (optional)" value={block.intro} max={200} onChange={(v) => set(index, { intro: v })} />
              <Rows rows={block.items} min={2} max={6} addLabel="+ Step" disabled={disabled} blank={() => ({ title: "", text: "" })} onChange={(items) => set(index, { items })}
                render={(item, update, i) => (
                  <div className="grid gap-2 md:grid-cols-[1fr_2fr]">
                    <input className={field} maxLength={60} value={item.title} placeholder={`Step ${i + 1}`} onChange={(e) => update({ ...item, title: e.target.value })} />
                    <input className={field} maxLength={200} value={item.text} placeholder="One short line" onChange={(e) => update({ ...item, text: e.target.value })} />
                  </div>
                )} />
              {navField(index, block)}
            </div>
          )}

          {block.type === "faq" && (
            <div className="space-y-3">
              <Text label="Title" value={block.title} max={60} onChange={(v) => set(index, { title: v })} placeholder="Quick answers" />
              <Rows rows={block.items} min={1} max={10} addLabel="+ Question" disabled={disabled} blank={() => ({ q: "", a: "" })} onChange={(items) => set(index, { items })}
                render={(item, update) => (
                  <div className="space-y-2">
                    <input className={field} maxLength={140} value={item.q} placeholder="Question" onChange={(e) => update({ ...item, q: e.target.value })} />
                    <textarea className={field} rows={2} maxLength={800} value={item.a} placeholder="Answer" onChange={(e) => update({ ...item, a: e.target.value })} />
                  </div>
                )} />
              {navField(index, block)}
            </div>
          )}

          {block.type === "cta" && (
            <div className="grid gap-3 md:grid-cols-2">
              <Text label="Small label (optional)" value={block.eyebrow} max={40} onChange={(v) => set(index, { eyebrow: v })} placeholder="Your pillow deserves this" />
              <Text label="Button text" value={block.buttonLabel} max={30} onChange={(v) => set(index, { buttonLabel: v })} />
              <Text className="md:col-span-2" label="Heading" value={block.title} max={90} onChange={(v) => set(index, { title: v })} placeholder="A softer landing starts here" />
              <Text className="md:col-span-2" label="Text (optional)" value={block.text} max={200} onChange={(v) => set(index, { text: v })} />
              <div className="md:col-span-2">{navField(index, block)}</div>
            </div>
          )}
        </div>
      ))}

      {error && <p role="alert" className="text-xs text-amber-800">{error}</p>}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2"><span className={small}>Next to Add to bag:</span>{addButtons(BUYBOX)}</div>
        <div className="flex flex-wrap items-center gap-2"><span className={small}>Below the product:</span>{addButtons(BELOW)}</div>
      </div>
      <p className="text-[10px] leading-5 text-[#8A8A8A]">Up to {MAX_BLOCKS} sections ({value.length} used). Badges, icon row, checklist, offer strip and pack cards can be added once each. Phone numbers, emails, links and “contact me” text are not allowed. {allowUrlInput ? "" : "Only photos you upload here are accepted."}</p>
    </div>
  );
}
