import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { publicProductWhere } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { ProductGrid } from "@/components/store/ProductGrid";
import type { StoreProduct } from "@/components/shop/CategoryProductCard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Search the collection" };
type Props = { searchParams: Promise<{ q?: string | string[]; category?: string; brand?: string; size?: string; color?: string; minPrice?: string; maxPrice?: string; availability?: string; sort?: string }> };

export default async function SearchPage({ searchParams }: Props) {
  const params = await searchParams;
  const query = (typeof params.q === "string" ? params.q : "").trim().slice(0, 80);
  const category = (params.category || "").slice(0, 80);
  const brand = (params.brand || "").slice(0, 80);
  const size = (params.size || "").slice(0, 30);
  const color = (params.color || "").slice(0, 40);
  const minPrice = Number(params.minPrice);
  const maxPrice = Number(params.maxPrice);
  const sort = params.sort || "relevance";
  const where: Prisma.ProductWhereInput = { ...publicProductWhere };
  if (query) where.OR = [
    { title: { contains: query, mode: "insensitive" } },
    { description: { contains: query, mode: "insensitive" } },
    { slug: { contains: query, mode: "insensitive" } },
    { tags: { has: query } },
  ];
  if (category) where.category = { slug: category, isActive: true };
  if (brand) where.brand = { slug: brand };
  const priceRange: { gte?: number; lte?: number } = {};
  if (Number.isFinite(minPrice) && params.minPrice) priceRange.gte = minPrice;
  if (Number.isFinite(maxPrice) && params.maxPrice) priceRange.lte = maxPrice;
  if (Object.keys(priceRange).length) where.price = priceRange;
  if (size || color || params.availability === "in-stock") where.variants = { some: { isActive: true, ...(size ? { size: { equals: size, mode: "insensitive" as const } } : {}), ...(color ? { colorName: { equals: color, mode: "insensitive" as const } } : {}), ...(params.availability === "in-stock" ? { stock: { gt: 0 } } : {}) } };
  if (params.availability === "out-of-stock") where.variants = { none: { isActive: true, stock: { gt: 0 } } };

  const orderBy: Prisma.ProductOrderByWithRelationInput[] = sort === "price-asc" ? [{ price: "asc" }] : sort === "price-desc" ? [{ price: "desc" }] : sort === "newest" ? [{ createdAt: "desc" }] : sort === "best-selling" ? [{ salesCount: "desc" }, { ratingAvg: "desc" }] : [{ isFeatured: "desc" }, { salesCount: "desc" }, { createdAt: "desc" }];
  let products: StoreProduct[] = [];
  let failed = false;
  let suggestions: { title: string }[] = [];
  try {
    const [rows, categories, brands, hints] = await Promise.all([
      db.product.findMany({ where, orderBy, take: 48, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { stock: true } } } }),
      db.category.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { name: true, slug: true } }),
      db.brand.findMany({ orderBy: { name: "asc" }, select: { name: true, slug: true } }),
      query ? db.product.findMany({ where: { ...publicProductWhere, title: { contains: query, mode: "insensitive" } }, select: { title: true }, take: 6 }) : Promise.resolve([]),
    ]);
    products = rows.map(row => ({ id: row.id, title: row.title, slug: row.slug, price: row.price.toString(), compareAtPrice: row.compareAtPrice?.toString() ?? null, badge: row.badge, image: row.media[0]?.url ?? null, brandName: row.brand?.name ?? null, inStock: row.variants.some(v => v.stock > 0), isNewArrival: row.isNewArrival }));
    suggestions = hints;
    if (query) {
      const customer = await getCustomerSession();
      if (customer) await db.searchLog.create({ data: { userId: customer.id, query, resultCount: rows.length } });
    }
    return <main id="main-content" className="min-h-[65vh] bg-ivory"><section className="bg-onyx py-14 text-center text-ivory sm:py-20"><Container><p className="text-[9px] uppercase tracking-[0.32em] text-gold">Find your JEEVA edit</p><h1 className="mt-3 font-display text-5xl sm:text-6xl">Search</h1><form action="/search" method="get" className="mx-auto mt-8 flex max-w-xl border-b border-gold/60"><label htmlFor="search-page-q" className="sr-only">Search products</label><input id="search-page-q" name="q" list="jeeva-search-suggestions" type="search" defaultValue={query} placeholder="Search products, styles or collections" className="w-full bg-transparent px-2 py-4 text-sm text-white outline-none placeholder:text-white/40"/><datalist id="jeeva-search-suggestions">{suggestions.map((s,i)=><option key={i} value={s.title}/>)}</datalist><button className="px-5 text-[9px] uppercase tracking-[0.2em] text-gold" type="submit">Search ↗</button></form></Container></section><Container className="py-12 sm:py-16"><form action="/search" method="get" className="mb-10 grid gap-3 border border-onyx/10 bg-white p-5 sm:grid-cols-2 lg:grid-cols-4"><input type="hidden" name="q" value={query}/><label className="text-[10px] uppercase tracking-wider text-onyx/60">Category<select name="category" defaultValue={category} className="mt-2 w-full border border-onyx/15 bg-white p-3 text-sm"><option value="">All categories</option>{categories.map(c=><option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label><label className="text-[10px] uppercase tracking-wider text-onyx/60">Brand<select name="brand" defaultValue={brand} className="mt-2 w-full border border-onyx/15 bg-white p-3 text-sm"><option value="">All brands</option>{brands.map(b=><option key={b.slug} value={b.slug}>{b.name}</option>)}</select></label><label className="text-[10px] uppercase tracking-wider text-onyx/60">Size<input name="size" defaultValue={size} placeholder="e.g. M, L, XL" className="mt-2 w-full border border-onyx/15 p-3 text-sm"/></label><label className="text-[10px] uppercase tracking-wider text-onyx/60">Colour<input name="color" defaultValue={color} placeholder="e.g. Black" className="mt-2 w-full border border-onyx/15 p-3 text-sm"/></label><label className="text-[10px] uppercase tracking-wider text-onyx/60">Minimum price<input name="minPrice" type="number" min="0" defaultValue={params.minPrice} className="mt-2 w-full border border-onyx/15 p-3 text-sm"/></label><label className="text-[10px] uppercase tracking-wider text-onyx/60">Maximum price<input name="maxPrice" type="number" min="0" defaultValue={params.maxPrice} className="mt-2 w-full border border-onyx/15 p-3 text-sm"/></label><label className="text-[10px] uppercase tracking-wider text-onyx/60">Availability<select name="availability" defaultValue={params.availability||""} className="mt-2 w-full border border-onyx/15 bg-white p-3 text-sm"><option value="">Any availability</option><option value="in-stock">In stock</option><option value="out-of-stock">Out of stock</option></select></label><label className="text-[10px] uppercase tracking-wider text-onyx/60">Sort by<select name="sort" defaultValue={sort} className="mt-2 w-full border border-onyx/15 bg-white p-3 text-sm"><option value="relevance">Most relevant</option><option value="newest">Newest</option><option value="price-asc">Price: low to high</option><option value="price-desc">Price: high to low</option><option value="best-selling">Best selling</option></select></label><div className="flex items-end gap-3 sm:col-span-2 lg:col-span-4"><button className="bg-onyx px-6 py-3 text-[10px] uppercase tracking-widest text-white">Apply filters</button><a href={query?"/search?q="+encodeURIComponent(query):"/search"} className="px-4 py-3 text-[10px] uppercase tracking-widest underline">Clear filters</a></div></form><div className="mb-8"><p className="text-[9px] uppercase tracking-[.25em] text-gold-deep">The collection</p><h2 className="mt-2 font-display text-3xl">{query ? `Results for “${query}”` : "Explore the collection"}</h2><p className="mt-2 text-xs text-onyx/50">{products.length} matching products</p></div><ProductGrid products={products} emptyTitle="No pieces found" emptyMessage="Try changing your filters or explore all JEEVA categories."/></Container></main>;
  } catch { failed = true; }
  return <main className="min-h-[65vh] bg-ivory py-16"><Container><p className="text-sm">{failed ? "Search is temporarily unavailable. Please try again." : "No products found."}</p></Container></main>;
}
