"use client";

import { useEffect, useRef, useState } from "react";
import { CategoryProductCard, PRODUCT_GRID_CLASS } from "@/components/shop/CategoryProductCard";
import type { ListProduct } from "@/lib/store-lists";

// Pages already loaded during this visit, per list: coming back does not load them again.
const loaded = new Map<string, { products: ListProduct[]; hasMore: boolean; at: number }>();
const KEEP_MS = 5 * 60 * 1000;
/**
 * Store product grid that loads 24 at a time: the first page comes with the page, the next pages load
 * when the shopper nears the end. `listQuery` is the API query for this list (kind, key and filters).
 */
export default function InfiniteProductGrid({ initial, total, listQuery, variant = "store", emptyTitle = "The collection is taking shape", emptyMessage = "Please check back soon for the next JEEVA edit." }: {
  initial: ListProduct[];
  total: number;
  listQuery: string;
  variant?: "store" | "seller";
  emptyTitle?: string;
  emptyMessage?: string;
}) {
  const remembered = loaded.get(listQuery);
  const fresh = remembered && Date.now() - remembered.at < KEEP_MS && remembered.products.length >= initial.length ? remembered : null;
  const [products, setProducts] = useState<ListProduct[]>(fresh?.products ?? initial);
  const [hasMore, setHasMore] = useState(fresh ? fresh.hasMore : initial.length < total);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  // A new filter or sort is a different list: start again from the page's first products.
  const [shownQuery, setShownQuery] = useState(listQuery);
  if (shownQuery !== listQuery) {
    setShownQuery(listQuery);
    setProducts(initial);
    setHasMore(initial.length < total);
  }

  async function loadMore() {
    if (busy.current || !hasMore) return;
    busy.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const response = await fetch(`/api/store/list?${listQuery}&offset=${products.length}`);
      if (!response.ok) throw new Error("load failed");
      const data = (await response.json()) as { products: ListProduct[]; hasMore: boolean };
      setProducts((current) => {
        const seen = new Set(current.map((p) => p.id));
        const next = [...current, ...data.products.filter((p) => !seen.has(p.id))];
        loaded.set(listQuery, { products: next, hasMore: data.hasMore, at: Date.now() });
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
  }, [hasMore, products.length, listQuery]);

  if (!products.length) {
    return variant === "seller" ? null : <div className="border border-onyx/10 bg-white px-6 py-16 text-center"><p className="font-display text-3xl">{emptyTitle}</p><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-onyx/55">{emptyMessage}</p></div>;
  }
  return (
    <>
      <div className={`${PRODUCT_GRID_CLASS} ${variant === "seller" ? "mt-10" : ""}`} aria-label={variant === "seller" ? "Products from this seller" : undefined}>
        {products.map((product) => <CategoryProductCard key={product.id} product={product} />)}
      </div>
      <div ref={sentinel} className="mt-10 flex min-h-12 items-center justify-center text-xs text-neutral-500">
        {hasMore ? (
          loading ? <span className="flex items-center gap-2"><span className="h-3 w-3 animate-spin rounded-full border border-neutral-400 border-t-transparent" />Loading more pieces…</span>
            : <button type="button" onClick={() => void loadMore()} className="border border-neutral-300 px-5 py-2.5 text-[10px] uppercase tracking-[0.18em] text-neutral-700 hover:border-neutral-600">{failed ? "Try again" : "Show more"}</button>
        ) : total > products.length ? null : <span className="text-[10px] uppercase tracking-[0.2em]">You have seen all {products.length} pieces</span>}
      </div>
    </>
  );
}
