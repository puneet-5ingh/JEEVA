"use client";

import { useEffect, useState } from "react";
import { cachedJson } from "@/lib/client-cache";
import { CategoryProductCard, type StoreProduct } from "@/components/shop/CategoryProductCard";
import CardRemoveButton from "@/components/shop/CardRemoveButton";

const KEY = "jeeva-recently-viewed";
const MAX = 12;
type Card = StoreProduct;

function readSlugs(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((s): s is string => typeof s === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

/** Remembers the product being viewed right away (the strip itself loads only when scrolled to). */
export function TrackRecentlyViewed({ slug }: { slug: string }) {
  useEffect(() => {
    const previous = readSlugs();
    try { window.localStorage.setItem(KEY, JSON.stringify([slug, ...previous.filter((s) => s !== slug)].slice(0, MAX))); } catch { /* storage unavailable */ }
  }, [slug]);
  return null;
}

/**
 * "Recently viewed" strip. Stored only on this device (no account needed). On a product page pass
 * `currentSlug`: it is remembered, and left out of the strip.
 */
export default function RecentlyViewed({ currentSlug, title = "Recently viewed", onHome = false }: { currentSlug?: string; title?: string; onHome?: boolean }) {
  const [cards, setCards] = useState<Card[]>([]);

  useEffect(() => {
    const show = readSlugs().filter((s) => s !== currentSlug).slice(0, 8);
    if (!show.length) return;
    let active = true;
    cachedJson<{ products?: Card[] }>(`/api/products/cards?slugs=${encodeURIComponent(show.join(","))}`)
      .then((data) => { if (active && data?.products) setCards(data.products); })
      .catch(() => undefined);
    return () => { active = false; };
  }, [currentSlug]);

  // Takes one piece out of the strip and off this device's list.
  function remove(slug: string) {
    try { window.localStorage.setItem(KEY, JSON.stringify(readSlugs().filter((s) => s !== slug))); } catch { /* storage unavailable */ }
    setCards((old) => old.filter((card) => card.slug !== slug));
  }

  if (!cards.length) return null;
  const strip = (
    <section aria-label={title} className={onHome ? "" : "mt-20 border-t border-neutral-200 pt-12"}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[.25em] text-[#9a7b46]">Picked up where you left off</p>
          <h2 className="mt-3 font-serif text-3xl">{title}</h2>
        </div>
        <button type="button" onClick={() => { try { window.localStorage.removeItem(KEY); } catch { /* ignore */ } setCards([]); }} className="text-[10px] uppercase tracking-[0.16em] text-neutral-500 underline underline-offset-4 hover:text-[#9a7b46]">Clear</button>
      </div>
      {/* Room above and below so the hanger hook and the hover lift are not clipped by the scroll strip. */}
      <div className="category-experience experience-hanger -mx-1 mt-4 flex snap-x gap-4 overflow-x-auto px-1 pb-8 pt-6 [scrollbar-width:thin] sm:gap-6">
        {cards.map((card) => (
          <div key={card.slug} className="w-40 shrink-0 snap-start sm:w-52">
            <CategoryProductCard product={card} action={<CardRemoveButton label={`Remove ${card.title} from ${title}`} onClick={() => remove(card.slug)} />} />
          </div>
        ))}
      </div>
    </section>
  );
  // On the home page the strip sits in its own band, matching the other home sections.
  return onHome ? <div className="bg-ivory py-14"><div className="mx-auto w-full max-w-7xl px-5 sm:px-8">{strip}</div></div> : strip;
}
