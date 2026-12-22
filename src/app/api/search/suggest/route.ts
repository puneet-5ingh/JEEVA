import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import { withDealPricing } from "@/lib/deals";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// Live search suggestions for the header: a few matching products (with the price the cart will charge)
// and categories. Read-only, public catalogue only, rate limited per visitor.
export async function GET(request: Request) {
  const limited = rateLimit(`search-suggest:${clientKey(request)}`, 60, 60_000);
  if (!limited.ok) return NextResponse.json({ products: [], categories: [] }, { status: 429, headers: { "Retry-After": String(limited.retryAfterSeconds) } });

  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ products: [], categories: [] });

  const [rows, categories] = await Promise.all([
    db.product.findMany({
      where: {
        ...publicProductWhere,
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { brand: { name: { contains: q, mode: "insensitive" } } },
          { tags: { has: q.toLowerCase() } },
        ],
      },
      orderBy: [{ isBestSeller: "desc" }, { salesCount: "desc" }],
      take: 6,
      select: {
        id: true, slug: true, title: true, price: true, compareAtPrice: true, sellerId: true,
        brand: { select: { name: true } },
        media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } },
      },
    }),
    db.category.findMany({
      where: { isActive: true, name: { contains: q, mode: "insensitive" } },
      orderBy: { sortOrder: "asc" },
      take: 4,
      select: { name: true, slug: true },
    }),
  ]);
  const priced = await withDealPricing(rows);

  return NextResponse.json(
    {
      products: priced.map((row) => ({
        slug: row.slug,
        title: row.title,
        brand: row.brand?.name ?? null,
        image: row.media[0]?.url ?? null,
        price: Number(row.price.toString()),
        compareAtPrice: row.compareAtPrice && Number(row.compareAtPrice.toString()) > Number(row.price.toString()) ? Number(row.compareAtPrice.toString()) : null,
        badge: row.offerBadge ?? row.dealBadge ?? null,
      })),
      categories,
    },
    { headers: { "Cache-Control": "private, max-age=30" } },
  );
}
