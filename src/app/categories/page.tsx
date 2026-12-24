import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { absoluteUrl } from "@/lib/seo";
import { loadListPage } from "@/lib/store-lists";
import InfiniteProductGrid from "@/components/store/InfiniteProductGrid";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Shop all",
  description: "Every JEEVA piece in one place.",
  alternates: { canonical: absoluteUrl("/categories") },
  openGraph: { type: "website", url: absoluteUrl("/categories"), title: "Shop all", description: "Every JEEVA piece in one place." },
  twitter: { card: "summary_large_image", title: "Shop all", description: "Every JEEVA piece in one place." },
};

const SORTS = [
  { key: "", label: "Featured" },
  { key: "newest", label: "Newest" },
  { key: "best-selling", label: "Best selling" },
  { key: "price-asc", label: "Price: low to high" },
  { key: "price-desc", label: "Price: high to low" },
] as const;

/** Shop all: every live product, with category chips and sort in a sticky liquid-glass bar. */
export default async function ShopAllPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value) ?? "";
  const sort = SORTS.some((s) => s.key === one(raw.sort)) ? one(raw.sort) : "";
  const category = one(raw.category).slice(0, 80);
  const params: Record<string, string> = {};
  if (sort) params.sort = sort;
  if (category) params.category = category;

  const [categories, page] = await Promise.all([
    db.category.findMany({ where: { isActive: true, parentId: null }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, slug: true } }),
    loadListPage("search", "", params, 0),
  ]);
  const products = page?.products ?? [];
  const total = page?.total ?? 0;
  const listQuery = new URLSearchParams({ kind: "search", key: "", ...params }).toString();
  const hrefWith = (next: { sort?: string; category?: string }) => {
    const query = new URLSearchParams();
    const s = next.sort ?? sort;
    const c = next.category ?? category;
    if (s) query.set("sort", s);
    if (c) query.set("category", c);
    const text = query.toString();
    return text ? `/categories?${text}` : "/categories";
  };
  const chip = (active: boolean) => `shrink-0 rounded-full px-3.5 py-1.5 text-[12px] transition-colors duration-200 ${active ? "bg-[#0A0A0A] text-white" : "text-[#333333] hover:bg-[#0A0A0A] hover:text-white"}`;

  return (
    <main id="main-content" className="min-h-screen bg-ivory">
      <div className="px-2 pb-16 pt-8 sm:px-4 sm:pt-12">
        <div className="flex flex-wrap items-end justify-between gap-3 px-1">
          <div>
            <h1 className="text-[32px] font-semibold leading-none tracking-tight text-[#0A0A0A] sm:text-[44px]">Shop all</h1>
            <p className="mt-2 text-[13px] text-[#5C5C5C]">{total} {total === 1 ? "piece" : "pieces"}{category ? ` in ${categories.find((c) => c.slug === category)?.name ?? "this category"}` : ""}</p>
          </div>
        </div>

        <div className="sticky top-12 z-30 mt-5 sm:top-14">
          <div className="flex items-center gap-2">
            <div className="jeeva-liquid flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-full p-1.5 [scrollbar-width:none]">
              <Link href={hrefWith({ category: "" })} className={chip(!category)}>All</Link>
              {categories.map((c) => <Link key={c.id} href={hrefWith({ category: c.slug })} className={chip(category === c.slug)}>{c.name}</Link>)}
            </div>
            <details className="jeeva-liquid relative shrink-0 rounded-full p-1.5">
              <summary className="cursor-pointer list-none whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12px] text-[#0A0A0A] hover:bg-black/[0.06]">Sort<span className="hidden sm:inline">: {SORTS.find((s) => s.key === sort)?.label}</span></summary>
              <div className="jeeva-liquid-panel absolute right-0 top-full z-40 mt-2 w-52 rounded-[18px] p-1.5">
                {SORTS.map((s) => <Link key={s.key || "featured"} href={hrefWith({ sort: s.key })} className={`block rounded-full px-3.5 py-2 text-[12px] transition-colors duration-200 ${sort === s.key ? "bg-[#0A0A0A] text-white" : "text-[#333333] hover:bg-[#0A0A0A] hover:text-white"}`}>{s.label}</Link>)}
              </div>
            </details>
          </div>
        </div>

        <div className="mt-6">
          <InfiniteProductGrid initial={products} total={total} listQuery={listQuery} emptyTitle="Nothing here yet" emptyMessage="New pieces will appear here as soon as they go live." />
        </div>
      </div>
    </main>
  );
}
