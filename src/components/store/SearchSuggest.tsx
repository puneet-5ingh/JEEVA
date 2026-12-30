"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { sizedImage } from "@/lib/media-paths";

type Suggestion = {
  products: { slug: string; title: string; brand: string | null; image: string | null; price: number; compareAtPrice: number | null; badge: string | null }[];
  categories: { name: string; slug: string }[];
};

const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);

/**
 * Header search with live suggestions (products with price, and categories).
 * Works without JavaScript as a plain GET form to /search. Keyboard: ↑ ↓ to move, Enter to open, Esc to close.
 */
export function SearchSuggest({ inputId, placeholder, variant }: { inputId: string; placeholder: string; variant: "desktop" | "mobile" }) {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState("");
  const [data, setData] = useState<Suggestion | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setData(null); setLoading(false); return; }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/search/suggest?q=${encodeURIComponent(term)}`, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : null))
        .then((json: Suggestion | null) => { if (json) { setData(json); setActive(-1); } })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 180);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [q]);

  useEffect(() => {
    function onDown(event: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, []);

  const links = [
    ...(data?.products ?? []).map((p) => `/products/${p.slug}`),
    ...(data?.categories ?? []).map((c) => `/category/${c.slug}`),
  ];
  const showPanel = open && q.trim().length >= 2 && (loading || data !== null);

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") { setOpen(false); return; }
    if (!links.length) return;
    if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActive((i) => (i + 1) % links.length); }
    if (event.key === "ArrowUp") { event.preventDefault(); setActive((i) => (i <= 0 ? links.length - 1 : i - 1)); }
    if (event.key === "Enter" && active >= 0 && links[active]) { event.preventDefault(); setOpen(false); router.push(links[active]!); }
  }

  const desktop = variant === "desktop";
  return (
    <form ref={boxRef} action="/search" method="get" role="search" className={desktop ? "relative ml-auto flex shrink-0 rounded-full border border-white/60 bg-white/65 px-2 backdrop-blur-md focus-within:border-gold-deep" : "relative flex items-stretch rounded-full border border-white/70 bg-white/45 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] focus-within:border-gold-deep/50 focus-within:bg-white/60"}>
      <label htmlFor={inputId} className="sr-only">Search products</label>
      <input
        id={inputId}
        name="q"
        type="search"
        autoComplete="off"
        placeholder={placeholder}
        value={q}
        onChange={(event) => { setQ(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        className={desktop ? "w-36 bg-transparent px-2 py-2 text-xs text-onyx !outline-none placeholder:text-onyx/40 lg:w-44" : "min-w-0 flex-1 bg-transparent px-4 py-3 text-sm text-onyx !outline-none placeholder:text-onyx/40"}
      />
      {desktop ? (
        <button type="submit" aria-label="Search" className="px-2 text-gold-deep hover:text-onyx"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></button>
      ) : (
        <button type="submit" className="m-1 rounded-full bg-onyx px-5 text-[10px] font-semibold uppercase tracking-[0.16em] text-ivory transition hover:bg-[#2a2720]">Go</button>
      )}

      {showPanel && (
        <div id={listId} role="listbox" className={`jeeva-liquid-panel absolute top-full z-50 mt-3 max-h-[70vh] overflow-y-auto rounded-[22px] text-[#090909] ${desktop ? "" : "!bg-[#FBF8F1]/95"} ${desktop ? "right-0 w-[24rem]" : "inset-x-0"}`}>
          {loading && !data ? (
            <p className="px-4 py-4 text-xs text-neutral-500">Searching…</p>
          ) : data && (data.products.length || data.categories.length) ? (
            <>
              {data.products.length > 0 && <p className="px-4 pt-3 text-[9px] font-semibold uppercase tracking-[0.22em] text-[#9A7B46]">Products</p>}
              {data.products.map((p, index) => (
                <Link key={p.slug} id={`${listId}-${index}`} role="option" aria-selected={active === index} href={`/products/${p.slug}`} onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 px-4 py-2.5 transition ${active === index ? "bg-white/60" : "hover:bg-white/45"}`}>
                  <span className="h-14 w-11 shrink-0 overflow-hidden bg-[#ECE5D8]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {p.image ? <img src={sizedImage(p.image) ?? p.image} alt="" className="h-full w-full object-cover" loading="lazy" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    {p.brand && <span className="block text-[9px] uppercase tracking-[0.18em] text-[#9A7B46]">{p.brand}</span>}
                    <span className="block truncate font-serif text-sm">{p.title}</span>
                    <span className="mt-0.5 flex items-baseline gap-2 text-xs">
                      <span className="font-semibold tabular-nums">{inr(p.price)}</span>
                      {p.compareAtPrice && <span className="tabular-nums text-neutral-400 line-through">{inr(p.compareAtPrice)}</span>}
                      {p.badge && <span className="truncate text-[9px] font-semibold uppercase tracking-wider text-[#9A7B46]">{p.badge}</span>}
                    </span>
                  </span>
                </Link>
              ))}
              {data.categories.length > 0 && <p className="border-t border-[#B99A68]/20 px-4 pt-3 text-[9px] font-semibold uppercase tracking-[0.22em] text-[#9A7B46]">Categories</p>}
              {data.categories.map((c, i) => {
                const index = data.products.length + i;
                return (
                  <Link key={c.slug} id={`${listId}-${index}`} role="option" aria-selected={active === index} href={`/category/${c.slug}`} onClick={() => setOpen(false)}
                    className={`block px-4 py-2 text-sm transition ${active === index ? "bg-white/60" : "hover:bg-white/45"}`}>{c.name}</Link>
                );
              })}
              <Link href={`/search?q=${encodeURIComponent(q.trim())}`} onClick={() => setOpen(false)} className="mt-1 block border-t border-[#B99A68]/20 px-4 py-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#090909] hover:text-[#9A7B46]">See all results for “{q.trim()}” ↗</Link>
            </>
          ) : (
            <p className="px-4 py-4 text-xs text-neutral-500">No matches yet. Press Enter to search the full collection.</p>
          )}
        </div>
      )}
    </form>
  );
}
