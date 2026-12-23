import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import { withDealPricing } from "@/lib/deals";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { cardPhotos } from "@/lib/card-colors";

export const dynamic = "force-dynamic";

// Product cards for "Recently viewed" / "Continue browsing" (slugs come from the shopper's own device). Public catalogue only.
export async function GET(request: Request) {
  const limited = rateLimit(`product-cards:${clientKey(request)}`, 60, 60_000);
  if (!limited.ok) return NextResponse.json({ products: [] }, { status: 429 });
  const slugs = [...new Set((new URL(request.url).searchParams.get("slugs") ?? "").split(",").map((s) => s.trim()).filter((s) => /^[a-z0-9-]{1,200}$/.test(s)))].slice(0, 12);
  if (!slugs.length) return NextResponse.json({ products: [] });
  const rows = await db.product.findMany({
    where: { ...publicProductWhere, slug: { in: slugs } },
    select: { id: true, slug: true, title: true, price: true, compareAtPrice: true, sellerId: true, badge: true, isNewArrival: true, ratingAvg: true, ratingCount: true, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { colorName: true, colorHex: true, stock: true } }, media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12, select: { url: true, colorName: true } } },
  });
  const priced = await withDealPricing(rows);
  const bySlug = new Map(priced.map((row) => [row.slug, row]));
  // Keep the shopper's order (most recent first).
  const products = slugs.flatMap((slug) => {
    const row = bySlug.get(slug);
    if (!row) return [];
    // Same shape as the store's product card.
    return [{
      id: row.id, slug: row.slug, title: row.title, ...cardPhotos(row.media, row.variants),
      price: row.price.toString(), compareAtPrice: row.compareAtPrice?.toString() ?? null,
      badge: row.badge, brandName: row.brand?.name ?? null, inStock: row.variants.some((variant) => variant.stock > 0), isNewArrival: row.isNewArrival,
      ratingAvg: Number(row.ratingAvg), ratingCount: row.ratingCount,
    }];
  });
  return NextResponse.json({ products }, { headers: { "Cache-Control": "private, max-age=60" } });
}
