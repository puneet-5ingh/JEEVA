import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import InfiniteProductGrid from "@/components/store/InfiniteProductGrid";
import { absoluteUrl } from "@/lib/seo";
import { loadListPage } from "@/lib/store-lists";

const collections: Record<string, { title: string; eyebrow: string; description: string }> = {
  "new-arrivals": { title: "New Arrivals", eyebrow: "Fresh from the house", description: "Discover the latest pieces added to the JEEVA collection." },
  "best-sellers": { title: "Best sellers", eyebrow: "The favourites", description: "Explore customer favourites and the pieces that define the JEEVA edit." },
  featured: { title: "Featured edit", eyebrow: "Selected by JEEVA", description: "A considered selection of featured pieces from across the collection." },
  trending: { title: "Trending now", eyebrow: "In the moment", description: "Explore the styles currently highlighted by JEEVA." },
};
export const dynamic = "force-dynamic";
async function loadOwnerCollection(slug: string) {
  return db.collection.findFirst({ where: { slug, isActive: true }, select: { id: true, name: true, description: true, isExclusive: true } }).catch(() => null);
}
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> { const { slug } = await params; const owned = collections[slug] ? null : await loadOwnerCollection(slug); const info = collections[slug] ?? (owned ? { title: owned.name, eyebrow: "", description: owned.description ?? `Shop the ${owned.name} collection on JEEVA.` } : undefined);
  if (!info) return { title: "Collection", robots: { index: false, follow: true } };
  return { title: `${info.title}`, description: info.description, alternates: { canonical: absoluteUrl(`/collections/${slug}`) } }; }

export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const owned = collections[slug] ? null : await loadOwnerCollection(slug);
  const info = collections[slug] ?? (owned ? { title: owned.name, eyebrow: owned.isExclusive ? "JEEVA exclusive" : "Curated by JEEVA", description: owned.description ?? `Shop the ${owned.name} collection.` } : undefined);
  if (!info) notFound();
  // First 24 pieces; the rest load as the shopper scrolls (same filters and order via /api/store/list).
  let page: Awaited<ReturnType<typeof loadListPage>> = null;
  let failed = false;
  try { page = await loadListPage("collection", slug, {}, 0); } catch { failed = true; }
  const products = page?.products ?? [];
  const total = page?.total ?? 0;
  // Same look as Shop all: a clean light heading, then the product grid.
  return <main id="main-content" className="min-h-[65vh] bg-ivory">
    <div className="px-2 pb-16 pt-8 sm:px-4 sm:pt-12">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4 px-1">
        <div className="max-w-2xl">
          {info.eyebrow && <p className="text-[10px] uppercase tracking-[0.28em] text-[#5C5C5C]">{info.eyebrow}</p>}
          <h1 className="mt-2 text-[32px] font-semibold leading-none tracking-tight text-[#0A0A0A] sm:text-[44px]">{info.title}</h1>
          <p className="mt-3 text-[14px] leading-6 text-[#5C5C5C]">{info.description}</p>
        </div>
        <p className="text-[13px] text-[#5C5C5C]">{total} {total === 1 ? "piece" : "pieces"}</p>
      </header>
      {failed ? <p className="rounded-[14px] bg-white p-6 text-sm text-[#333333]">This collection is temporarily unavailable.</p> : <InfiniteProductGrid initial={products} total={total} listQuery={`kind=collection&key=${encodeURIComponent(slug)}`} emptyTitle="This edit is being curated" emptyMessage="New pieces will appear here as soon as they are ready."/>}
    </div>
  </main>;
}
