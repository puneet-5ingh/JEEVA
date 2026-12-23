import Link from "next/link";
import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import { withDealPricing } from "@/lib/deals";
import { Container } from "@/components/ui/Container";
import { ProductGrid } from "@/components/store/ProductGrid";
import DealCountdown from "@/components/shop/DealCountdown";
import { cardPhotos } from "@/lib/card-colors";

/** "Today's deals" row on the homepage while at least one deal is running. */
export default async function HomeDeals() {
  const now = new Date();
  const deal = await db.flashSale
    .findFirst({ where: { isActive: true, startsAt: { lte: now }, endsAt: { gt: now } }, orderBy: { endsAt: "asc" }, select: { name: true, endsAt: true, discountPercent: true } })
    .catch(() => null);
  if (!deal) return null;
  const rows = await db.product.findMany({
    where: { ...publicProductWhere, flashSales: { some: { flashSale: { isActive: true, startsAt: { lte: now }, endsAt: { gt: now } } } } },
    take: 8,
    orderBy: [{ salesCount: "desc" }, { createdAt: "desc" }],
    include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { stock: true, colorName: true, colorHex: true } } },
  });
  if (!rows.length) return null;
  const products = (await withDealPricing(rows)).map((item) => ({
    id: item.id, title: item.title, slug: item.slug, price: item.price.toString(), compareAtPrice: item.compareAtPrice?.toString() ?? null,
    badge: item.badge, ...cardPhotos(item.media, item.variants), brandName: item.brand?.name ?? null, inStock: item.variants.some((v) => v.stock > 0), isNewArrival: item.isNewArrival,
  }));
  return (
    <section className="bg-white py-14 sm:py-20">
      <Container>
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[9px] uppercase tracking-[0.32em] text-[#8a1c1c]">Limited time</p>
            <h2 className="mt-3 font-display text-4xl sm:text-5xl">Today&apos;s deals</h2>
            <DealCountdown endsAt={deal.endsAt.toISOString()} label={`${deal.name} · up to ${Math.round(Number(deal.discountPercent))}% off`} />
          </div>
          <Link href="/sale" className="text-xs uppercase tracking-[0.2em] underline underline-offset-4">See all offers</Link>
        </div>
        <ProductGrid products={products} />
      </Container>
    </section>
  );
}
