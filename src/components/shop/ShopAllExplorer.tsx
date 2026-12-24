"use client";

import { useEffect, useMemo, useState } from "react";
import { CategoryProductCard } from "@/components/shop/CategoryProductCard";
import { colorShade } from "@/lib/card-colors";
import type { ShopItem } from "@/lib/shop-catalogue";

type Avail = "in" | "out";
type Filters = { category: string[]; gender: string[]; size: string[]; color: string[]; type: string[]; fit: string[]; avail: Avail[]; min: number | null; max: number | null; sort: string };
type ListFacet = "category" | "gender" | "size" | "color" | "type" | "fit" | "avail";

const EMPTY: Filters = { category: [], gender: [], size: [], color: [], type: [], fit: [], avail: [], min: null, max: null, sort: "featured" };
const SORTS = [
  { key: "featured", label: "Featured" },
  { key: "newest", label: "Newest" },
  { key: "price-asc", label: "Price: low to high" },
  { key: "price-desc", label: "Price: high to low" },
  { key: "az", label: "A to Z" },
];
const LETTER_SIZES = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL"];
const lc = (value: string) => value.toLowerCase();

function sizeOrder(a: string, b: string) {
  const ia = LETTER_SIZES.indexOf(a.toUpperCase());
  const ib = LETTER_SIZES.indexOf(b.toUpperCase());
  if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  const na = Number.parseFloat(a);
  const nb = Number.parseFloat(b);
  if (Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  return a.localeCompare(b);
}

function readUrl(): Filters {
  if (typeof window === "undefined") return EMPTY;
  const q = new URLSearchParams(window.location.search);
  const list = (key: string) => (q.get(key) ?? "").split(",").map((v) => v.trim()).filter(Boolean).slice(0, 40);
  const num = (key: string) => { const v = Number(q.get(key)); return q.get(key) && Number.isFinite(v) ? v : null; };
  return {
    category: list("category"), gender: list("for"), size: list("size"), color: list("color"), type: list("type"), fit: list("fit"),
    avail: list("availability").filter((v): v is Avail => v === "in" || v === "out"),
    min: num("min"), max: num("max"), sort: SORTS.some((s) => s.key === q.get("sort")) ? (q.get("sort") as string) : "featured",
  };
}

type GridView = "nine" | "sixteen";

function writeUrl(f: Filters, view: GridView) {
  const q = new URLSearchParams();
  const put = (key: string, values: string[]) => { if (values.length) q.set(key, values.join(",")); };
  put("category", f.category); put("for", f.gender); put("size", f.size); put("color", f.color); put("type", f.type); put("fit", f.fit); put("availability", f.avail);
  if (f.min !== null) q.set("min", String(f.min));
  if (f.max !== null) q.set("max", String(f.max));
  if (f.sort !== "featured") q.set("sort", f.sort);
  q.set("view", view);
  const text = q.toString();
  window.history.replaceState(window.history.state, "", text ? `${window.location.pathname}?${text}` : window.location.pathname);
}

/** Does this product match every filter except `skip`? Size, colour and availability must hold on the same variant. */
function matches(item: ShopItem, f: Filters, skip?: ListFacet | "price") {
  if (skip !== "gender" && f.gender.length && !f.gender.some((g) => item.gender === g || item.gender === "UNISEX")) return false;
  if (skip !== "category" && f.category.length && !f.category.includes(item.category)) return false;
  if (skip !== "type" && f.type.length && !f.type.includes(item.type)) return false;
  if (skip !== "fit" && f.fit.length && !item.fits.some((fit) => f.fit.includes(fit))) return false;
  if (skip !== "price" && f.min !== null && item.price < f.min) return false;
  if (skip !== "price" && f.max !== null && item.price > f.max) return false;
  const sizes = skip === "size" ? [] : f.size.map(lc);
  const colors = skip === "color" ? [] : f.color.map(lc);
  const avail = skip === "avail" ? [] : f.avail;
  if (!sizes.length && !colors.length && !avail.length) return true;
  const candidates = item.variants.filter((v) => (!sizes.length || (v.size !== null && sizes.includes(lc(v.size)))) && (!colors.length || (v.color !== null && colors.includes(lc(v.color)))));
  if (!candidates.length) return false;
  const inStock = candidates.some((v) => v.stock > 0);
  if (avail.length === 1) return avail[0] === "in" ? inStock : !inStock;
  return true;
}

function sortItems(items: ShopItem[], sort: string) {
  const list = [...items];
  if (sort === "newest") list.sort((a, b) => b.createdAt - a.createdAt);
  else if (sort === "price-asc") list.sort((a, b) => a.price - b.price);
  else if (sort === "price-desc") list.sort((a, b) => b.price - a.price);
  else if (sort === "az") list.sort((a, b) => a.title.localeCompare(b.title));
  else list.sort((a, b) => Number(b.featured) - Number(a.featured) || b.sales - a.sales || b.createdAt - a.createdAt);
  return list;
}

/**
 * Shop all with advanced filters: everything filters instantly in the browser (no reload), every
 * option shows how many products it would give (size excepted), size + colour must exist on the same
 * variant, a chosen colour switches card photos to that colour, and the filters live in the link.
 */
export default function ShopAllExplorer({ items, showCategories = true }: { items: ShopItem[]; showCategories?: boolean }) {
  const [f, setF] = useState<Filters>(EMPTY);
  const [view, setView] = useState<GridView>("sixteen");
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setF(readUrl());
    const asked = new URLSearchParams(window.location.search).get("view");
    setView(asked === "nine" || asked === "large" ? "nine" : asked === "sixteen" ? "sixteen" : window.matchMedia("(max-width: 639px)").matches ? "nine" : "sixteen");
    setReady(true);
  }, []);
  useEffect(() => { if (ready) writeUrl(f, view); }, [f, view, ready]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = previous; };
  }, [open]);

  // Options are built from the products themselves.
  const options = useMemo(() => {
    const sizes = new Set<string>();
    const colors = new Map<string, string>();
    const types = new Set<string>();
    const categories = new Set<string>();
    const fits = new Set<string>();
    const genders = new Set<string>();
    let lo = Infinity;
    let hi = 0;
    for (const item of items) {
      item.variants.forEach((v) => { if (v.size) sizes.add(v.size); if (v.color && !colors.has(lc(v.color))) colors.set(lc(v.color), v.color); });
      types.add(item.type);
      categories.add(item.category);
      item.fits.forEach((fit) => fits.add(fit));
      if (item.gender === "MEN" || item.gender === "UNISEX") genders.add("MEN");
      if (item.gender === "WOMEN" || item.gender === "UNISEX") genders.add("WOMEN");
      lo = Math.min(lo, item.price);
      hi = Math.max(hi, item.price);
    }
    const hexByColor = new Map<string, string | null>();
    for (const item of items) for (const c of item.card.colors ?? []) if (!hexByColor.has(lc(c.name))) hexByColor.set(lc(c.name), colorShade(c.name, c.hex));
    return {
      genders: ["MEN", "WOMEN"].filter((g) => genders.has(g)),
      sizes: [...sizes].sort(sizeOrder),
      colors: [...colors.values()].sort((a, b) => a.localeCompare(b)).map((name) => ({ name, shade: hexByColor.get(lc(name)) ?? colorShade(name, null) })),
      types: [...types].sort((a, b) => a.localeCompare(b)),
      categories: [...categories].sort((a, b) => a.localeCompare(b)),
      fits: [...fits].sort((a, b) => a.localeCompare(b)),
      priceMin: Number.isFinite(lo) ? Math.floor(lo / 100) * 100 : 0,
      priceMax: hi > 0 ? Math.ceil(hi / 100) * 100 : 100,
    };
  }, [items]);

  const results = useMemo(() => sortItems(items.filter((item) => matches(item, f)), f.sort), [items, f]);
  const count = (facet: ListFacet, value: string) => items.filter((item) => matches(item, { ...f, [facet]: [value] }, undefined)).length;
  const toggle = (facet: ListFacet, value: string) => setF((cur) => {
    const list = cur[facet] as string[];
    return { ...cur, [facet]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] };
  });
  const activeCount = f.category.length + f.gender.length + f.size.length + f.color.length + f.type.length + f.fit.length + f.avail.length + (f.min !== null || f.max !== null ? 1 : 0);
  const removeAll = () => setF((cur) => ({ ...EMPTY, sort: cur.sort }));
  const colorHint = f.color.length === 1 ? f.color[0]! : null;

  const genderLabel = (g: string) => (g === "MEN" ? "Men" : "Women");
  const availLabel = (a: string) => (a === "in" ? "In stock" : "Sold out");
  const chips = [
    ...f.category.map((v) => ({ key: `k${v}`, label: v, clear: () => toggle("category", v) })),
    ...f.gender.map((v) => ({ key: `g${v}`, label: genderLabel(v), clear: () => toggle("gender", v) })),
    ...f.type.map((v) => ({ key: `t${v}`, label: v, clear: () => toggle("type", v) })),
    ...f.size.map((v) => ({ key: `s${v}`, label: `Size ${v}`, clear: () => toggle("size", v) })),
    ...f.color.map((v) => ({ key: `c${v}`, label: v, clear: () => toggle("color", v) })),
    ...f.fit.map((v) => ({ key: `f${v}`, label: v, clear: () => toggle("fit", v) })),
    ...f.avail.map((v) => ({ key: `a${v}`, label: availLabel(v), clear: () => toggle("avail", v) })),
    ...(f.min !== null || f.max !== null ? [{ key: "price", label: `₹${(f.min ?? options.priceMin).toLocaleString("en-IN")} – ₹${(f.max ?? options.priceMax).toLocaleString("en-IN")}`, clear: () => setF((cur) => ({ ...cur, min: null, max: null })) }] : []),
  ];

  const pill = (selected: boolean, disabled: boolean) => `inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13px] transition-colors duration-200 ${selected ? "bg-[#0A0A0A] text-white" : disabled ? "jeeva-liquid-pill cursor-not-allowed text-black/[0.42]" : "jeeva-liquid-pill text-[#0A0A0A] hover:bg-[#0A0A0A] hover:text-white"}`;
  const option = (facet: ListFacet, value: string, label: string, opts: { showCount?: boolean; dot?: string | null } = {}) => {
    const selected = (f[facet] as string[]).includes(value);
    const n = opts.showCount === false ? null : count(facet, value);
    const disabled = !selected && n === 0;
    return (
      <button key={value} type="button" aria-pressed={selected} disabled={disabled} onClick={() => toggle(facet, value)} className={pill(selected, disabled)}>
        {opts.dot !== undefined && <span aria-hidden="true" className="h-3.5 w-3.5 rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.12)]" style={{ background: opts.dot ?? "conic-gradient(#e74c3c,#f1c40f,#2ecc71,#3498db,#9b59b6,#e74c3c)" }} />}
        {label}{n !== null && <span className={selected ? "text-white/60" : "text-black/40"}>{n}</span>}
      </button>
    );
  };
  const section = (title: string, body: React.ReactNode) => (
    <section className="border-t border-black/[0.08] py-5 first:border-t-0 first:pt-0">
      <h3 className="mb-3 text-[14px] font-semibold text-[#0A0A0A]">{title}</h3>
      <div className="flex flex-wrap gap-2">{body}</div>
    </section>
  );

  const lo = f.min ?? options.priceMin;
  const hi = f.max ?? options.priceMax;
  const span = Math.max(100, options.priceMax - options.priceMin);
  const setPrice = (which: "min" | "max", value: number) => setF((cur) => {
    const a = which === "min" ? Math.min(value, (cur.max ?? options.priceMax) - 100) : cur.min ?? options.priceMin;
    const b = which === "max" ? Math.max(value, (cur.min ?? options.priceMin) + 100) : cur.max ?? options.priceMax;
    return { ...cur, min: a <= options.priceMin ? null : a, max: b >= options.priceMax ? null : b };
  });

  // 9-grid: 3 per row (2 on a phone). 16-grid: 4 per row (3 on a phone: 4 would be too small to read or tap).
  const gridClass = view === "nine" ? "grid grid-cols-2 gap-x-1 gap-y-7 sm:grid-cols-3" : "jeeva-grid-dense grid grid-cols-3 gap-x-1 gap-y-6 sm:grid-cols-4";
  const topButton = "jeeva-liquid-pill inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13px] text-[#0A0A0A] shadow-[0_1px_2px_rgba(0,0,0,.06)] transition-colors duration-200 hover:bg-[#F5F5F5]";

  return (
    <>
      <div className="jeeva-liquid sticky top-[52px] z-30 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-full py-1.5 pl-5 pr-1.5 sm:top-[60px]">
        <p className="text-[13px] text-[#333333]" aria-live="polite">{results.length} {results.length === 1 ? "item" : "items"}</p>
        <div className="flex items-center gap-2">
          <div className="jeeva-liquid-pill flex rounded-full p-1" role="group" aria-label="Grid size">
            {(["nine", "sixteen"] as const).map((v) => {
              const n = v === "nine" ? 3 : 4;
              const cell = (16 - (n - 1) * 1.6) / n;
              return (
                <button key={v} type="button" aria-pressed={view === v} aria-label={v === "nine" ? "3 per row (2 on phone)" : "4 per row (3 on phone)"} title={v === "nine" ? "Bigger cards" : "More cards"} onClick={() => setView(v)} className={`grid h-7 w-8 place-items-center rounded-full transition-colors duration-200 ${view === v ? "bg-[#0A0A0A] text-white" : "text-[#5C5C5C] hover:text-[#0A0A0A]"}`}>
                  <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true">
                    {Array.from({ length: n * n }, (_, i) => <rect key={i} x={(i % n) * (cell + 1.6)} y={Math.floor(i / n) * (cell + 1.6)} width={cell} height={cell} rx={0.8} />)}
                  </svg>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={topButton}>
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true"><path d="M2 4h12M4.5 8h7M7 12h2" /></svg>
            Advanced filters
            {activeCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-[#0A0A0A] px-1.5 text-[11px] font-semibold text-white">{activeCount}</span>}
          </button>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {chips.map((chip) => (
            <button key={chip.key} type="button" onClick={chip.clear} className="inline-flex h-8 items-center gap-2 rounded-full bg-[#0A0A0A] pl-3.5 pr-2.5 text-[12px] text-white" aria-label={`Remove filter ${chip.label}`}>
              {chip.label}<span aria-hidden="true" className="text-[14px] leading-none text-white/70">×</span>
            </button>
          ))}
          <button type="button" onClick={removeAll} className="h-8 px-2 text-[12px] text-[#5C5C5C] underline underline-offset-4 hover:text-[#0A0A0A]">Remove all</button>
        </div>
      )}

      <div className="mt-6">
        {results.length ? (
          <div className={gridClass}>{results.map((item) => <CategoryProductCard key={item.card.id} product={item.card} colorHint={colorHint} />)}</div>
        ) : (
          <div className="rounded-[14px] bg-white px-6 py-16 text-center">
            <p className="text-[18px] font-semibold text-[#0A0A0A]">No products match these filters</p>
            <button type="button" onClick={removeAll} className="mt-4 rounded-full bg-[#0A0A0A] px-5 py-2.5 text-[13px] text-white">Remove all filters</button>
          </div>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Advanced filters">
          <button type="button" aria-label="Close filters" tabIndex={-1} onClick={() => setOpen(false)} className="jeeva-menu-scrim absolute inset-0 cursor-default bg-black/25" />
          <aside className="jeeva-liquid-panel jeeva-filter-slide absolute inset-y-2 left-2 right-2 flex flex-col overflow-hidden rounded-[24px] sm:left-auto sm:w-[410px]">
            <div className="flex items-center justify-between px-6 pb-3 pt-5">
              <h2 className="text-[18px] font-semibold text-[#0A0A0A]">Filters</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close filters" className="grid h-9 w-9 place-items-center rounded-full jeeva-liquid-pill text-[#0A0A0A]">
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-6 pb-4">
              {showCategories && options.categories.length > 1 && section("Category", options.categories.map((c) => option("category", c, c)))}
              {options.genders.length > 0 && section("For", options.genders.map((g) => option("gender", g, genderLabel(g))))}
              {options.sizes.length > 0 && section("Size", options.sizes.map((s) => option("size", s, s, { showCount: false })))}
              {options.colors.length > 0 && section("Colour", options.colors.map((c) => option("color", c.name, c.name, { dot: c.shade })))}
              {options.types.length > 0 && section("Type", options.types.filter((t) => !f.category.length || f.type.includes(t) || items.some((i) => i.type === t && f.category.includes(i.category))).map((t) => option("type", t, t)))}
              {section("Price", (
                <div className="w-full">
                  <div className="flex justify-between text-[13px] text-[#0A0A0A]"><span>₹{lo.toLocaleString("en-IN")}</span><span>₹{hi.toLocaleString("en-IN")}</span></div>
                  <div className="jeeva-range relative mt-3 h-6">
                    <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-black/10" />
                    <div className="absolute top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-[#0A0A0A]" style={{ left: `${((lo - options.priceMin) / span) * 100}%`, right: `${100 - ((hi - options.priceMin) / span) * 100}%` }} />
                    <input type="range" aria-label="Minimum price" min={options.priceMin} max={options.priceMax} step={100} value={lo} onChange={(e) => setPrice("min", Number(e.target.value))} className="absolute inset-0 w-full" />
                    <input type="range" aria-label="Maximum price" min={options.priceMin} max={options.priceMax} step={100} value={hi} onChange={(e) => setPrice("max", Number(e.target.value))} className="absolute inset-0 w-full" />
                  </div>
                </div>
              ))}
              {options.fits.length > 0 && section("Fit and details", options.fits.map((fit) => option("fit", fit, fit)))}
              {section("Availability", (["in", "out"] as const).map((a) => option("avail", a, availLabel(a))))}
              {section("Sort by", SORTS.map((s) => (
                <button key={s.key} type="button" aria-pressed={f.sort === s.key} onClick={() => setF((cur) => ({ ...cur, sort: s.key }))} className={pill(f.sort === s.key, false)}>{s.label}</button>
              )))}
            </div>
            <div className="flex gap-2 border-t border-black/[0.08] px-6 py-4">
              <button type="button" onClick={removeAll} className="jeeva-liquid-pill h-11 flex-1 rounded-full text-[13px] text-[#0A0A0A]">Remove all</button>
              <button type="button" onClick={() => setOpen(false)} className="h-11 flex-[1.4] rounded-full bg-[#0A0A0A] text-[13px] font-medium text-white">Show {results.length} {results.length === 1 ? "product" : "products"}</button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
