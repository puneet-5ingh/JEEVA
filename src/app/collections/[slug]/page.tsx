import type { Metadata } from "next";
import type { Prisma } from "@prisma/client";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { ProductGrid } from "@/components/store/ProductGrid";
import type { StoreProduct } from "@/components/shop/CategoryProductCard";
import { absoluteUrl } from "@/lib/seo";

const collections: Record<string, { title: string; eyebrow: string; description: string }> = {
  "new-arrivals": { title: "New Arrivals", eyebrow: "Fresh from the house", description: "Discover the latest pieces added to the JEEVA collection." },
  "best-sellers": { title: "Best sellers", eyebrow: "The favourites", description: "Explore customer favourites and the pieces that define the JEEVA edit." },
  featured: { title: "Featured edit", eyebrow: "Selected by JEEVA", description: "A considered selection of featured pieces from across the collection." },
  trending: { title: "Trending now", eyebrow: "In the moment", description: "Explore the styles currently highlighted by JEEVA." },
};
export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> { const { slug } = await params; const info = collections[slug];
  if (!info) return { title: "Collection", robots: { index: false, follow: true } };
  return { title: `${info.title}`, description: info.description, alternates: { canonical: absoluteUrl(`/collections/${slug}`) } }; }

export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const info = collections[slug];
  if (!info) notFound();
  let products: StoreProduct[] = [];
  let failed = false;
  try {
    const where: Prisma.ProductWhereInput = slug === "new-arrivals" ? { ...publicProductWhere, isNewArrival: true } : slug === "best-sellers" ? { ...publicProductWhere, OR: [{ isBestSeller: true }, { salesCount: { gt: 0 } }] } : slug === "featured" ? { ...publicProductWhere, isFeatured: true } : { ...publicProductWhere, isTrending: true };
    const rows = await db.product.findMany({ where, orderBy: slug === "best-sellers" ? [{ isBestSeller: "desc" }, { salesCount: "desc" }, { createdAt: "desc" }] : [{ createdAt: "desc" }], take: 48, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { stock: true } } } });
    products = rows.map((row) => ({ id: row.id, title: row.title, slug: row.slug, price: row.price.toString(), compareAtPrice: row.compareAtPrice?.toString() ?? null, badge: row.badge, image: row.media[0]?.url ?? null, brandName: row.brand?.name ?? null, inStock: row.variants.some((variant) => variant.stock > 0), isNewArrival: row.isNewArrival }));
  } catch { failed = true; }
  return <main id="main-content" className="min-h-[65vh] bg-ivory"><section className={slug === "new-arrivals" ? "relative overflow-hidden bg-[radial-gradient(ellipse_at_top,#2b2417_0%,#0c0a07_62%)] py-24 text-center text-ivory sm:py-36" : "bg-onyx py-16 text-center text-ivory sm:py-24"}><Container>{slug === "new-arrivals" && <div className="flex items-center justify-center gap-5"><span className="h-px w-16 bg-gradient-to-r from-transparent to-[#d4af72]" /><span className="text-[10px] uppercase tracking-[0.42em] text-[#d4af72]">{info.eyebrow}</span><span className="h-px w-16 bg-gradient-to-l from-transparent to-[#d4af72]" /></div>}{!(slug === "new-arrivals") && <p className="text-[9px] uppercase tracking-[0.34em] text-gold">{info.eyebrow}</p>}<h1 className={slug === "new-arrivals" ? "mt-8 font-display text-6xl tracking-[0.06em] text-[#f6efe1] sm:text-8xl" : "mt-4 font-display text-5xl sm:text-7xl"}>{info.title}</h1><p className={slug === "new-arrivals" ? "mx-auto mt-7 max-w-xl text-sm leading-8 text-ivory/70" : "mx-auto mt-5 max-w-xl text-sm leading-7 text-ivory/55"}>{info.description}</p></Container></section><Container className="py-14 sm:py-20"><div className="mb-8 flex items-end justify-between gap-4"><div><p className="text-[9px] uppercase tracking-[0.25em] text-gold-deep">JEEVA selection</p><h2 className="mt-2 font-display text-3xl">Explore the edit</h2></div><p className="text-xs text-onyx/45">{products.length} pieces</p></div>{failed?<p className="border border-onyx/10 bg-white p-6 text-sm">This collection is temporarily unavailable.</p>:<ProductGrid products={products} fashion={slug === "new-arrivals"} emptyTitle="This edit is being curated" emptyMessage="New pieces will appear here as soon as they are ready."/>}</Container></main>;
}
