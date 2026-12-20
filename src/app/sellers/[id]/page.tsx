import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";

export const dynamic = "force-dynamic";

type StorePageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ q?: string; sort?: string }>;
};

const SORTS: Record<"popular" | "new" | "price-asc" | "price-desc", { label: string; order: Prisma.ProductOrderByWithRelationInput[] }> = {
  popular: { label: "Most popular", order: [{ isBestSeller: "desc" }, { salesCount: "desc" }] },
  new: { label: "Newest", order: [{ createdAt: "desc" }] },
  "price-asc": { label: "Price: low to high", order: [{ price: "asc" }] },
  "price-desc": { label: "Price: high to low", order: [{ price: "desc" }] },
};
type SortKey = "popular" | "new" | "price-asc" | "price-desc";

// Public seller storefront. Shows only the store name, its rating and its active products.
// Bank, PAN, GST, contact details and commission are never selected here.
export async function generateMetadata({ params }: StorePageProps): Promise<Metadata> {
  const { id } = await params;
  const seller = await db.seller.findFirst({ where: { id, status: "ACTIVE" }, select: { businessName: true } });
  if (!seller) return { title: "Store not found", robots: { index: false } };
  return { title: `${seller.businessName} · JEEVA`, description: `Shop products from ${seller.businessName} on JEEVA.` };
}

function formatINR(value: unknown) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value ?? 0));
}

export default async function SellerStorePage({ params, searchParams }: StorePageProps) {
  const { id } = await params;
  const { q, sort } = await searchParams;
  const sortKey: SortKey = sort && sort in SORTS ? (sort as SortKey) : "popular";
  const term = (q ?? "").trim().slice(0, 80);

  const seller = await db.seller.findFirst({ where: { id, status: "ACTIVE" }, select: { id: true, businessName: true } });
  if (!seller) notFound();

  const where: Prisma.ProductWhereInput = {
    ...publicProductWhere,
    sellerId: seller.id,
    ...(term ? { title: { contains: term, mode: "insensitive" } } : {}),
  };

  const [products, totalActive, reviews] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: SORTS[sortKey].order,
      take: 48,
      select: {
        id: true, title: true, slug: true, price: true, compareAtPrice: true, ratingAvg: true, ratingCount: true,
        media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
      },
    }),
    db.product.count({ where: { ...publicProductWhere, sellerId: seller.id } }),
    db.review.aggregate({
      where: { status: "PUBLISHED", product: { sellerId: seller.id } },
      _avg: { rating: true },
      _count: { _all: true },
    }),
  ]);

  const avg = reviews._avg.rating ? Number(reviews._avg.rating).toFixed(1) : null;

  return (
    <main className="mx-auto max-w-[1400px] px-5 py-12 text-neutral-900 sm:px-8">
      <header className="border-b border-neutral-200 pb-8">
        <p className="text-[10px] uppercase tracking-[.25em] text-[#9a7b46]">Marketplace seller</p>
        <h1 className="mt-3 font-serif text-4xl tracking-tight sm:text-5xl">{seller.businessName}</h1>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-neutral-600">
          <span>{totalActive} product{totalActive === 1 ? "" : "s"}</span>
          {avg ? <span aria-label={`Average rating ${avg} out of 5 from ${reviews._count._all} reviews`}>★ {avg} average · {reviews._count._all} review{reviews._count._all === 1 ? "" : "s"}</span> : <span>No reviews yet</span>}
        </div>
      </header>

      <form method="get" className="mt-8 flex flex-wrap items-end gap-3" role="search">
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
      </form>

      {products.length ? (
        <section className="mt-8 grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-4" aria-label="Products from this seller">
          {products.map((item) => (
            <Link key={item.id} href={`/products/${item.slug}`} className="group">
              <div className="overflow-hidden bg-[#f0eee9]">
                {item.media[0]?.url ? (
                  <img src={item.media[0].url} alt={item.title} className="aspect-[4/5] w-full object-cover transition duration-500 group-hover:scale-105" />
                ) : <div className="aspect-[4/5]" />}
              </div>
              <p className="mt-3 text-sm">{item.title}</p>
              <p className="mt-1 text-xs text-neutral-600">
                {formatINR(item.price)}
                {item.compareAtPrice && Number(item.compareAtPrice) > Number(item.price) ? <span className="ml-2 text-neutral-400 line-through">{formatINR(item.compareAtPrice)}</span> : null}
              </p>
              {item.ratingCount > 0 && <p className="mt-1 text-xs text-neutral-500">★ {Number(item.ratingAvg).toFixed(1)} ({item.ratingCount})</p>}
            </Link>
          ))}
        </section>
      ) : (
        <p className="mt-12 text-center text-sm text-neutral-500">{term ? `No products match “${term}” in this store.` : "This store has no products available right now."}</p>
      )}
    </main>
  );
}
