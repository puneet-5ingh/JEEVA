"use client";

import { useEffect, useRef, useState } from "react";
import CategoryCard from "@/components/shop/CategoryCard";
import { PRODUCT_GRID_CLASS } from "@/components/shop/CategoryProductCard";
import type { CategoryCardData } from "@/lib/category-products";

// Pages already loaded in this visit, per category: coming back does not load them again.
const loadedPages = new Map<string, { cards: CategoryCardData[]; hasMore: boolean; at: number }>();
const KEEP_MS = 5 * 60 * 1000;

/** Category grid: the first page comes with the page; the next pages load as the shopper nears the end. */
export default function CategoryInfiniteGrid({ slug, initial, total, displayType }: { slug: string; initial: CategoryCardData[]; total: number; displayType: string }) {
  const remembered = loadedPages.get(slug);
  const fresh = remembered && Date.now() - remembered.at < KEEP_MS && remembered.cards.length >= initial.length ? remembered : null;
  const [cards, setCards] = useState<CategoryCardData[]>(fresh?.cards ?? initial);
  const [hasMore, setHasMore] = useState(fresh ? fresh.hasMore : initial.length < total);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  async function loadMore() {
    if (busy.current || !hasMore) return;
    busy.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const response = await fetch(`/api/category/${encodeURIComponent(slug)}/products?offset=${cards.length}`);
      if (!response.ok) throw new Error("load failed");
      const data = (await response.json()) as { cards: CategoryCardData[]; hasMore: boolean };
      setCards((current) => {
        const seen = new Set(current.map((c) => c.id));
        const next = [...current, ...data.cards.filter((c) => !seen.has(c.id))];
        loadedPages.set(slug, { cards: next, hasMore: data.hasMore, at: Date.now() });
        return next;
      });
      setHasMore(data.hasMore);
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore) return;
    const observer = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) void loadMore(); }, { rootMargin: "700px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMore, cards.length, slug]);

  return (
    <>
      <div className={PRODUCT_GRID_CLASS}>
        {cards.map((product) => <CategoryCard key={product.id} product={product} displayType={displayType} />)}
      </div>
      <div ref={sentinel} className="mt-10 flex min-h-12 flex-col items-center justify-center gap-3 text-xs text-neutral-500">
        {hasMore ? (
          loading ? <span className="flex items-center gap-2"><span className="h-3 w-3 animate-spin rounded-full border border-neutral-400 border-t-transparent" />Loading more pieces…</span>
            : <button type="button" onClick={() => void loadMore()} className="border border-neutral-300 px-5 py-2.5 text-[10px] uppercase tracking-[0.18em] text-neutral-700 hover:border-neutral-600">{failed ? "Try again" : "Show more"}</button>
        ) : cards.length > 0 ? <span className="text-[10px] uppercase tracking-[0.2em]">You have seen all {cards.length} pieces</span> : null}
      </div>
    </>
  );
}
