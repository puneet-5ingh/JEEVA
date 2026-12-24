import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { Container } from "@/components/ui/Container";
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
  return <main id="main-content" className="min-h-[65vh] bg-ivory"><section className={slug === "new-arrivals" ? "relative overflow-hidden bg-[radial-gradient(ellipse_at_top,#1A4537_0%,#050505_62%)] py-24 text-center text-ivory sm:py-36" : "bg-onyx py-16 text-center text-ivory sm:py-24"}><Container>{slug === "new-arrivals" && <div className="flex items-center justify-center gap-5"><span className="h-px w-16 bg-gradient-to-r from-transparent to-[#D9D9D9]" /><span className="text-[10px] uppercase tracking-[0.42em] text-[#D9D9D9]">{info.eyebrow}</span><span className="h-px w-16 bg-gradient-to-l from-transparent to-[#D9D9D9]" /></div>}{!(slug === "new-arrivals") && <p className="text-[9px] uppercase tracking-[0.34em] text-gold">{info.eyebrow}</p>}<h1 className={slug === "new-arrivals" ? "mt-8 font-display text-6xl tracking-[0.06em] text-[#EFEFEF] sm:text-8xl" : "mt-4 font-display text-5xl sm:text-7xl"}>{info.title}</h1><p className={slug === "new-arrivals" ? "mx-auto mt-7 max-w-xl text-sm leading-8 text-ivory/70" : "mx-auto mt-5 max-w-xl text-sm leading-7 text-ivory/55"}>{info.description}</p></Container></section><Container className="py-14 sm:py-20"><div className="mb-8 flex items-end justify-between gap-4"><div><p className="text-[9px] uppercase tracking-[0.25em] text-gold-deep">JEEVA selection</p><h2 className="mt-2 font-display text-3xl">Explore the edit</h2></div><p className="text-xs text-onyx/45">{total} pieces</p></div>{failed?<p className="border border-onyx/10 bg-white p-6 text-sm">This collection is temporarily unavailable.</p>:<InfiniteProductGrid initial={products} total={total} listQuery={`kind=collection&key=${encodeURIComponent(slug)}`} emptyTitle="This edit is being curated" emptyMessage="New pieces will appear here as soon as they are ready."/>}</Container></main>;
}
