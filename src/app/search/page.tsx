import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { publicProductWhere } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { ProductGrid } from "@/components/store/ProductGrid";
import type { StoreProduct } from "@/components/shop/CategoryProductCard";
import { absoluteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const params = await searchParams;
  // Filtered result pages duplicate each other, so only the plain search page is indexed.
  const filtered = Object.values(params).some((v) => v !== undefined && v !== "");
  return {
    title: "Search the collection",
    alternates: { canonical: absoluteUrl("/search") },
    robots: { index: !filtered, follow: true },
  };
}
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
  let sizeOptions: string[] = [];
  let colorOptions: string[] = [];
  try {
    const [rows, categories, brands, hints] = await Promise.all([
      db.product.findMany({ where, orderBy, take: 48, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { stock: true } } } }),
      db.category.findMany({ where: { isActive: true, products: { some: { status: "ACTIVE", deletedAt: null, variants: { some: { isActive: true, stock: { gt: 0 } } } } } }, orderBy: { sortOrder: "asc" }, select: { name: true, slug: true } }),
      db.brand.findMany({ orderBy: { name: "asc" }, select: { name: true, slug: true } }),
      query ? db.product.findMany({ where: { ...publicProductWhere, title: { contains: query, mode: "insensitive" } }, select: { title: true }, take: 6 }) : Promise.resolve([]),
    ]);
    // Only offer sizes and colours that exist for the chosen category (toys and accessories show none).
    const variantRows = await db.productVariant.findMany({ where: { isActive: true, product: { ...publicProductWhere, ...(category ? { category: { slug: category, isActive: true } } : {}) } }, select: { size: true, colorName: true }, take: 2000 });
    sizeOptions = [...new Set(variantRows.map((v) => v.size).filter((x): x is string => Boolean(x)))].sort();
    colorOptions = [...new Set(variantRows.map((v) => v.colorName).filter((x): x is string => Boolean(x)))].sort();
    products = rows.map(row => ({ id: row.id, title: row.title, slug: row.slug, price: row.price.toString(), compareAtPrice: row.compareAtPrice?.toString() ?? null, badge: row.badge, image: row.media[0]?.url ?? null, brandName: row.brand?.name ?? null, inStock: row.variants.some(v => v.stock > 0), isNewArrival: row.isNewArrival }));
    suggestions = hints;
    if (query) {
      const customer = await getCustomerSession();
      if (customer) await db.searchLog.create({ data: { userId: customer.id, query, resultCount: rows.length } });
    }
    const activeFilters = [category, brand, size, color].filter(Boolean).length;
    const clearHref = query ? "/search?q=" + encodeURIComponent(query) : "/search";
    const fieldClass = "mt-1.5 w-full border border-onyx/15 bg-white px-3 py-2 text-xs text-onyx outline-none focus:border-gold";
    const labelClass = "text-[9px] uppercase tracking-[0.16em] text-onyx/60";
    return <main id="main-content" className="min-h-[65vh] bg-ivory">
      <Container className="pt-8 pb-16 sm:pt-12">
        
        <header className="mt-4 flex flex-col gap-2 border-b border-onyx/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[9px] uppercase tracking-[0.3em] text-gold-deep">The collection</p>
            <h1 className="mt-2 font-display text-3xl text-onyx sm:text-4xl">{query ? `Results for “${query}”` : "All pieces"}</h1>
          </div>
          <p className="text-xs text-onyx/55" aria-live="polite">{products.length} {products.length === 1 ? "piece" : "pieces"}{activeFilters > 0 ? ` · ${activeFilters} filter${activeFilters > 1 ? "s" : ""} on` : ""}</p>
        </header>
        <form action="/search" method="get" className="flex flex-wrap items-center gap-2 py-5">
          <input type="hidden" name="q" value={query} />
          <details className="group relative">
            <summary className="flex cursor-pointer list-none items-center gap-2 border border-onyx/20 bg-white px-4 py-2.5 text-[10px] uppercase tracking-[0.16em] text-onyx transition hover:border-gold [&::-webkit-details-marker]:hidden">
              Filters{activeFilters > 0 && <span className="bg-gold px-1.5 text-[9px] text-onyx">{activeFilters}</span>}<span aria-hidden="true" className="text-onyx/40 transition group-open:rotate-180">▾</span>
            </summary>
            <div className="absolute left-0 top-full z-30 mt-2 grid w-[min(92vw,360px)] gap-3 border border-onyx/10 bg-white p-4 shadow-xl sm:grid-cols-2">
              <label className={labelClass}>Category<select name="category" defaultValue={category} className={fieldClass}><option value="">All categories</option>{categories.map(c=><option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>
              <label className={labelClass}>Brand<select name="brand" defaultValue={brand} className={fieldClass}><option value="">All brands</option>{brands.map(b=><option key={b.slug} value={b.slug}>{b.name}</option>)}</select></label>
              {sizeOptions.length > 0 && <label className={labelClass}>Size<select name="size" defaultValue={size} className={fieldClass}><option value="">All sizes</option>{sizeOptions.map((z) => <option key={z} value={z}>{z}</option>)}</select></label>}
              {colorOptions.length > 0 && <label className={labelClass}>Colour<select name="color" defaultValue={color} className={fieldClass}><option value="">All colours</option>{colorOptions.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>}
              
              
              
              <div className="flex items-center justify-between sm:col-span-2">
                <a href={clearHref} className="text-[10px] uppercase tracking-widest text-onyx/60 underline">Clear all</a>
                <button type="submit" className="bg-onyx px-5 py-2.5 text-[10px] uppercase tracking-widest text-white transition hover:bg-gold hover:text-onyx">Apply</button>
              </div>
            </div>
          </details>
          <label className="ml-auto flex items-center gap-2 text-[9px] uppercase tracking-[0.16em] text-onyx/60">Sort
            <select name="sort" defaultValue={sort} className="border border-onyx/20 bg-white px-3 py-2.5 text-[10px] uppercase tracking-[0.12em] text-onyx outline-none focus:border-gold">
              <option value="relevance">Most relevant</option>
              <option value="newest">Newest</option>
              <option value="price-asc">Price: low to high</option>
              <option value="price-desc">Price: high to low</option>
              <option value="best-selling">Best selling</option>
            </select>
          </label>
          <button type="submit" className="border border-onyx/20 bg-white px-4 py-2.5 text-[10px] uppercase tracking-[0.16em] text-onyx transition hover:border-gold">Apply</button>
        </form>
        <ProductGrid products={products} emptyTitle="No pieces found" emptyMessage="Try changing your filters or explore all JEEVA categories."/>
      </Container>
    </main>;
  } catch { failed = true; }
  return <main className="min-h-[65vh] bg-ivory py-16"><Container><p className="text-sm">{failed ? "Search is temporarily unavailable. Please try again." : "No products found."}</p></Container></main>;
}
