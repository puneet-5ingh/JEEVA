import type { Metadata } from "next";

import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { publicProductWhere } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import InfiniteProductGrid from "@/components/store/InfiniteProductGrid";
import { loadListPage, searchFilters, type ListProduct } from "@/lib/store-lists";
import { absoluteUrl } from "@/lib/seo";
import Link from "next/link";
import { redirect } from "next/navigation";
import SoftGetForm from "@/components/store/SoftGetForm";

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
  // "All pieces" (search with nothing typed and no filter) is the same list as Shop all, so send it there.
  if (Object.values(params).every((value) => value === undefined || value === "" || (Array.isArray(value) && value.every((v) => !v)))) redirect("/categories");
  // Same filters and order as /api/store/list, which loads the next 24 as the shopper scrolls.
  const listParams = { q: typeof params.q === "string" ? params.q : "", category: params.category, brand: params.brand, size: params.size, color: params.color, minPrice: params.minPrice, maxPrice: params.maxPrice, availability: params.availability, sort: params.sort };
  const { query, category, brand, size, color, sort } = searchFilters(listParams);
  const listQuery = new URLSearchParams(Object.entries({ kind: "search", ...listParams }).filter(([, v]) => v) as [string, string][]).toString();
  let products: ListProduct[] = [];
  let total = 0;
  let failed = false;
  let suggestions: { title: string }[] = [];
  let sizeOptions: string[] = [];
  let colorOptions: string[] = [];
  try {
    const [page, categories, brands, hints] = await Promise.all([
      loadListPage("search", "", listParams, 0),
      db.category.findMany({ where: { isActive: true, products: { some: { status: "ACTIVE", deletedAt: null, variants: { some: { isActive: true, stock: { gt: 0 } } } } } }, orderBy: { sortOrder: "asc" }, select: { name: true, slug: true } }),
      db.brand.findMany({ orderBy: { name: "asc" }, select: { name: true, slug: true } }),
      query ? db.product.findMany({ where: { ...publicProductWhere, title: { contains: query, mode: "insensitive" } }, select: { title: true }, take: 6 }) : Promise.resolve([]),
    ]);
    // Only offer sizes and colours that exist for the chosen category (toys and accessories show none).
    const variantRows = await db.productVariant.findMany({ where: { isActive: true, product: { ...publicProductWhere, ...(category ? { category: { slug: category, isActive: true } } : {}) } }, select: { size: true, colorName: true }, take: 2000 });
    sizeOptions = [...new Set(variantRows.map((v) => v.size).filter((x): x is string => Boolean(x)))].sort();
    colorOptions = [...new Set(variantRows.map((v) => v.colorName).filter((x): x is string => Boolean(x)))].sort();
    products = page?.products ?? [];
    total = page?.total ?? 0;
    suggestions = hints;
    if (query) {
      const customer = await getCustomerSession();
      if (customer) await db.searchLog.create({ data: { userId: customer.id, query, resultCount: total } });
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
            <h1 className="mt-2 font-display text-3xl text-onyx sm:text-4xl">{query ? `Results for “${query}”` : "Search results"}</h1>
          </div>
          <p className="text-xs text-onyx/55" aria-live="polite">{total} {total === 1 ? "piece" : "pieces"}{activeFilters > 0 ? ` · ${activeFilters} filter${activeFilters > 1 ? "s" : ""} on` : ""}</p>
        </header>
        <SoftGetForm action="/search" className="flex flex-wrap items-center gap-2 py-5">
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
                <Link href={clearHref} scroll={false} className="text-[10px] uppercase tracking-widest text-onyx/60 underline">Clear all</Link>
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
        </SoftGetForm>
        <InfiniteProductGrid initial={products} total={total} listQuery={listQuery} emptyTitle="No pieces found" emptyMessage="Try changing your filters or explore all JEEVA categories."/>
      </Container>
    </main>;
  } catch { failed = true; }
  return <main className="min-h-[65vh] bg-ivory py-16"><Container><p className="text-sm">{failed ? "Search is temporarily unavailable. Please try again." : "No products found."}</p></Container></main>;
}
