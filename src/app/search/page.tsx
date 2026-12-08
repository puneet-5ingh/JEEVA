import type { Metadata } from "next";
import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { ProductGrid } from "@/components/store/ProductGrid";
import type { StoreProduct } from "@/components/shop/CategoryProductCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Search the collection" };
type Props = { searchParams: Promise<{ q?: string | string[] }> };

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const query = (typeof params.q === "string" ? params.q : "").trim().slice(0, 80);
  let products: StoreProduct[] = [];
  let failed = false;
  if (query) {
    try {
      const rows = await db.product.findMany({
        where: { ...publicProductWhere, OR: [{ title: { contains: query, mode: "insensitive" } }, { description: { contains: query, mode: "insensitive" } }, { slug: { contains: query, mode: "insensitive" } }, { tags: { has: query } }] },
        orderBy: [{ isFeatured: "desc" }, { salesCount: "desc" }, { createdAt: "desc" }], take: 36,
        include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { stock: true } } },
      });
      products = rows.map((row) => ({ id: row.id, title: row.title, slug: row.slug, price: row.price.toString(), compareAtPrice: row.compareAtPrice?.toString() ?? null, badge: row.badge, image: row.media[0]?.url ?? null, brandName: row.brand?.name ?? null, inStock: row.variants.some((variant) => variant.stock > 0), isNewArrival: row.isNewArrival }));
    } catch { failed = true; }
  }
  return <main id="main-content" className="min-h-[65vh] bg-ivory"><section className="bg-onyx py-14 text-center text-ivory sm:py-20"><Container><p className="text-[9px] uppercase tracking-[0.32em] text-gold">Find your JEEVA edit</p><h1 className="mt-3 font-display text-5xl sm:text-6xl">Search</h1><form action="/search" method="get" className="mx-auto mt-8 flex max-w-xl border-b border-gold/60"><label htmlFor="search-page-q" className="sr-only">Search products</label><input id="search-page-q" name="q" type="search" defaultValue={query} placeholder="Search products, styles or collections" className="w-full bg-transparent px-2 py-4 text-sm text-white outline-none placeholder:text-white/40"/><button className="px-5 text-[9px] uppercase tracking-[0.2em] text-gold" type="submit">Search ↗</button></form></Container></section><Container className="py-14 sm:py-20"><div className="mb-8"><p className="text-[9px] uppercase tracking-[0.25em] text-gold-deep">The collection</p><h2 className="mt-2 font-display text-3xl">{query ? `Results for “${query}”` : "What are you looking for?"}</h2>{query&&<p className="mt-2 text-xs text-onyx/50">{products.length} matching products</p>}</div>{failed?<p className="border border-onyx/10 bg-white p-6 text-sm">Search is temporarily unavailable. Please try again.</p>:query?<ProductGrid products={products} emptyTitle="No pieces found" emptyMessage="Try another keyword, or explore all JEEVA categories."/>:<p className="text-sm text-onyx/55">Enter a product name or keyword above to search the collection.</p>}</Container></main>;
}
