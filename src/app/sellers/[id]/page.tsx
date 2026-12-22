import Link from "next/link";
import SoftGetForm from "@/components/store/SoftGetForm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import TrustedSellerBadge from "@/components/store/TrustedSellerBadge";
import { cachedSellerRating } from "@/lib/seller-rating";
import { loadListPage, SELLER_SORTS, type SellerSortKey } from "@/lib/store-lists";
import InfiniteProductGrid from "@/components/store/InfiniteProductGrid";

export const dynamic = "force-dynamic";

type StorePageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string; sort?: string }>;
};

const SORTS = SELLER_SORTS;
type SortKey = SellerSortKey;

// Public seller storefront. Shows only the store name, its rating and its active products.
// Bank, PAN, GST, contact details and commission are never selected here.
export async function generateMetadata({ params }: StorePageProps): Promise<Metadata> {
  const { id } = await params;
  const seller = await db.seller.findFirst({ where: { id, status: "ACTIVE" }, select: { businessName: true } });
  if (!seller) return { title: "Store not found", robots: { index: false } };
  return { title: seller.businessName, description: `Shop products from ${seller.businessName} on JEEVA.` };
}

export default async function SellerStorePage({ params, searchParams }: StorePageProps) {
  const { id } = await params;
  const { q, sort } = await searchParams;
  const sortKey: SortKey = sort && sort in SORTS ? (sort as SortKey) : "popular";
  const term = (q ?? "").trim().slice(0, 80);

  const seller = await db.seller.findFirst({ where: { id, status: "ACTIVE" }, select: { id: true, businessName: true } });
  if (!seller) notFound();

  // First 24 products; the rest load as the shopper scrolls (same filters and order via /api/store/list).
  const [page, totalActive, reviews] = await Promise.all([
    loadListPage("seller", seller.id, { q: term, sort: sortKey }, 0),
    db.product.count({ where: { ...publicProductWhere, sellerId: seller.id } }),
    db.review.aggregate({
      where: { status: "PUBLISHED", product: { sellerId: seller.id } },
      _avg: { rating: true },
      _count: { _all: true },
    }),
  ]);

  const avg = reviews._avg.rating ? Number(reviews._avg.rating).toFixed(1) : null;
  const rating = await cachedSellerRating(seller.id).catch(() => null);

  return (
    <main className="mx-auto max-w-[1400px] px-5 py-12 text-neutral-900 sm:px-8">
      <header className="border-b border-neutral-200 pb-8">
        <p className="text-[10px] uppercase tracking-[.25em] text-[#9a7b46]">Marketplace seller</p>
        <h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">{seller.businessName}</h1>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-neutral-600">
          {rating?.trusted && <TrustedSellerBadge />}
          <span>{totalActive} product{totalActive === 1 ? "" : "s"}</span>
          {rating?.onTimeRate != null && rating.readyTotal >= 5 && <span>{Math.round(rating.onTimeRate * 100)}% orders shipped on time</span>}
          {avg ? <span aria-label={`Average rating ${avg} out of 5 from ${reviews._count._all} reviews`}>★ {avg} average · {reviews._count._all} review{reviews._count._all === 1 ? "" : "s"}</span> : <span>No reviews yet</span>}
        </div>
      </header>

      <SoftGetForm className="mt-8 flex flex-wrap items-end gap-3" role="search">
        <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-xs text-neutral-600">
          Search this store
          <input name="q" defaultValue={term} placeholder="Search products" className="border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-[#9a7b46] focus:outline-none" />
        </label>
        <label className="flex flex-col gap-1 text-xs text-neutral-600">
          Sort by
          <select name="sort" defaultValue={sortKey} className="border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 focus:border-[#9a7b46] focus:outline-none">
            {(Object.keys(SORTS) as SortKey[]).map((key) => <option key={key} value={key}>{SORTS[key].label}</option>)}
          </select>
        </label>
        <button type="submit" className="border border-neutral-900 px-5 py-2 text-xs uppercase tracking-[.15em] text-neutral-900 transition hover:bg-neutral-900 hover:text-white">Apply</button>
        {(term || sortKey !== "popular") && <Link href={`/sellers/${seller.id}`} className="py-2 text-xs text-neutral-600 underline underline-offset-4">Clear</Link>}
      </SoftGetForm>

      {(page?.total ?? 0) > 0 ? (
        <InfiniteProductGrid variant="seller" initial={page?.products ?? []} total={page?.total ?? 0} listQuery={new URLSearchParams({ kind: "seller", key: seller.id, ...(term ? { q: term } : {}), sort: sortKey }).toString()} />
      ) : (
        <p className="mt-12 text-center text-sm text-neutral-500">{term ? `No products match “${term}” in this store.` : "This store has no products available right now."}</p>
      )}
    </main>
  );
}
