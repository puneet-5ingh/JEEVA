"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CategoryProductCard, PRODUCT_GRID_CLASS, type StoreProduct } from "@/components/shop/CategoryProductCard";
import CardRemoveButton from "@/components/shop/CardRemoveButton";

type Item = Omit<StoreProduct, "id"> & { id: string; productId: string };
type Page = { items?: Item[]; total?: number; hasMore?: boolean; error?: string };

// Loads 24 saved pieces at a time; the next 24 load as the shopper nears the end. Photos load only when scrolled near.
export default function WishlistPage() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [moreFailed, setMoreFailed] = useState(false);
  const [removing, setRemoving] = useState("");
  const sentinel = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const fetchPage = useCallback(async (offset: number) => {
    const response = await fetch(`/api/customer/wishlist?offset=${offset}`, { cache: "no-store" });
    if (response.status === 401) { router.replace("/account/login?next=%2Fwishlist"); return null; }
    const data: Page = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Unable to load wishlist.");
    return data;
  }, [router]);

  useEffect(() => {
    let active = true;
    fetchPage(0).then((data) => {
      if (!active || !data) return;
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      setHasMore(Boolean(data.hasMore));
    }).catch((e) => { if (active) setError(e instanceof Error ? e.message : "Unable to load wishlist."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchPage]);

  const loadMore = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoadingMore(true);
    setMoreFailed(false);
    try {
      const data = await fetchPage(items.length);
      if (!data) return;
      setItems((old) => {
        const seen = new Set(old.map((item) => item.id));
        return [...old, ...(data.items ?? []).filter((item) => !seen.has(item.id))];
      });
      setTotal(data.total ?? 0);
      setHasMore(Boolean(data.hasMore));
    } catch {
      setMoreFailed(true);
    } finally {
      busy.current = false;
      setLoadingMore(false);
    }
  }, [fetchPage, items.length]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore || moreFailed) return;
    const observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) void loadMore(); }, { rootMargin: "600px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, moreFailed, loadMore]);

  async function remove(productId: string) {
    setRemoving(productId);
    setError("");
    const response = await fetch("/api/customer/wishlist", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId }) }).catch(() => null);
    setRemoving("");
    if (!response?.ok) { const data = await response?.json().catch(() => ({})); setError(data?.error || "Unable to remove item."); return; }
    setItems((old) => old.filter((item) => item.productId !== productId));
    setTotal((old) => Math.max(0, old - 1));
  }

  return (
    <main className="min-h-[65vh] bg-ivory py-14">
      <div className="mx-auto max-w-6xl px-5">
        <p className="text-[9px] uppercase tracking-[.3em] text-gold-deep">Your saved edit</p>
        <h1 className="mt-3 font-display text-5xl">Wishlist</h1>
        {!loading && total > 0 && <p className="mt-2 text-xs text-onyx/55">{total} {total === 1 ? "piece" : "pieces"} saved</p>}
        {error && <p role="alert" className="mt-5 text-sm text-red-700">{error}</p>}
        {loading ? (
          <p className="mt-10 text-sm text-onyx/50">Loading your wishlist…</p>
        ) : items.length === 0 ? (
          <div className="mt-10 border border-onyx/10 bg-white p-10 text-center">
            <p className="font-display text-3xl">Nothing saved just yet</p>
            <Link href="/categories" className="mt-6 inline-block bg-onyx px-7 py-3 text-xs uppercase tracking-widest text-white">Explore JEEVA</Link>
          </div>
        ) : (
          <>
            <div className={`${PRODUCT_GRID_CLASS} mt-12`}>
              {items.map((item) => (
                <CategoryProductCard
                  key={item.id}
                  product={{ ...item, id: item.productId }}
                  action={<CardRemoveButton label={`Remove ${item.title} from your wishlist`} disabled={removing === item.productId} onClick={() => void remove(item.productId)} />}
                />
              ))}
            </div>
            {hasMore && (
              <div ref={sentinel} className="mt-10 flex justify-center">
                {moreFailed ? (
                  <button type="button" onClick={() => void loadMore()} className="border border-onyx/20 px-6 py-3 text-[10px] uppercase tracking-widest">Try again</button>
                ) : (
                  <button type="button" onClick={() => void loadMore()} disabled={loadingMore} className="border border-onyx/20 px-6 py-3 text-[10px] uppercase tracking-widest disabled:opacity-50">{loadingMore ? "Loading…" : "Show more"}</button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
