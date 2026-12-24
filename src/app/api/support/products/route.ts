import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import { withDealPricing } from "@/lib/deals";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { hasShopFilters, parseShopIntent } from "@/lib/chat-intent";

export const dynamic = "force-dynamic";

/**
 * Chat product finder. Understands price limits, men/women, cheapest, on sale and newest; every remaining
 * word must match the title, tags, brand, category or a colour. "similar" finds pieces like a given product.
 */
export async function GET(request: Request) {
  const limited = rateLimit(`chat-products:${clientKey(request)}`, 40, 60_000);
  if (!limited.ok) return NextResponse.json({ products: [] }, { status: 429 });
  const params = new URL(request.url).searchParams;
  const similar = (params.get("similar") ?? "").slice(0, 40);
  const intent = parseShopIntent((params.get("q") ?? "").slice(0, 120));

  const where: Prisma.ProductWhereInput = { ...publicProductWhere };
  const and: Prisma.ProductWhereInput[] = [];
  if (similar) {
    const base = await db.product.findUnique({ where: { id: similar }, select: { id: true, categoryId: true, gender: true, price: true } });
    if (!base) return NextResponse.json({ products: [] });
    const price = Number(base.price);
    // Closest first: same category at a similar price; else same category; else similar price anywhere.
    const tiers: Prisma.ProductWhereInput[][] = [
      [{ categoryId: base.categoryId }, { price: { gte: Math.floor(price * 0.5), lte: Math.ceil(price * 1.8) } }],
      [{ categoryId: base.categoryId }],
      [{ gender: { in: [base.gender, "UNISEX"] } }, { price: { gte: Math.floor(price * 0.4), lte: Math.ceil(price * 2.5) } }],
    ];
    let chosen = tiers[tiers.length - 1] ?? [];
    for (const tier of tiers) {
      if ((await db.product.count({ where: { ...publicProductWhere, AND: [{ id: { not: base.id } }, ...tier] } })) > 0) { chosen = tier; break; }
    }
    and.push({ id: { not: base.id } }, ...chosen);
  } else {
    if (!intent.words.length && !hasShopFilters(intent)) return NextResponse.json({ products: [] });
    for (const w of intent.words) {
      and.push({
        OR: [
          { title: { contains: w, mode: "insensitive" } },
          { tags: { has: w } },
          { brand: { name: { contains: w, mode: "insensitive" } } },
          { category: { name: { contains: w, mode: "insensitive" } } },
          { category: { parent: { name: { contains: w, mode: "insensitive" } } } },
          { variants: { some: { isActive: true, colorName: { contains: w, mode: "insensitive" } } } },
        ],
      });
    }
    if (intent.minPrice !== null) and.push({ price: { gte: intent.minPrice } });
    if (intent.maxPrice !== null) and.push({ price: { lte: intent.maxPrice } });
    if (intent.gender) and.push({ gender: { in: [intent.gender, "UNISEX"] } });
    if (intent.onSale) and.push({ compareAtPrice: { not: null } });
  }
  where.AND = and;

  const orderBy: Prisma.ProductOrderByWithRelationInput[] =
    intent.sort === "priceAsc" ? [{ price: "asc" }] : intent.sort === "newest" ? [{ createdAt: "desc" }] : [{ isBestSeller: "desc" }, { salesCount: "desc" }, { createdAt: "desc" }];
  const [rows, total] = await Promise.all([
    db.product.findMany({
      where,
      orderBy,
      take: 4,
      select: { id: true, slug: true, title: true, price: true, compareAtPrice: true, sellerId: true, media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
    }),
    db.product.count({ where }),
  ]);
  const priced = await withDealPricing(rows);

  // "See all" opens the store search with the same understanding.
  const search = new URLSearchParams();
  if (intent.words.length) search.set("q", intent.words.join(" "));
  if (intent.minPrice !== null) search.set("minPrice", String(intent.minPrice));
  if (intent.maxPrice !== null) search.set("maxPrice", String(intent.maxPrice));
  if (intent.sort === "priceAsc") search.set("sort", "price-asc");
  if (intent.sort === "newest") search.set("sort", "newest");

  return NextResponse.json(
    {
      products: priced.map((row) => ({
        slug: row.slug,
        title: row.title,
        price: Number(row.price.toString()),
        compareAt: row.compareAtPrice ? Number(row.compareAtPrice.toString()) : null,
        image: row.media[0]?.url ?? null,
      })),
      total,
      understood: { minPrice: intent.minPrice, maxPrice: intent.maxPrice, gender: intent.gender, sort: intent.sort, onSale: intent.onSale, words: intent.words },
      seeAll: similar ? null : intent.onSale && !intent.words.length ? "/sale" : search.toString() ? `/search?${search.toString()}` : "/categories",
    },
    { headers: { "Cache-Control": "private, max-age=30" } },
  );
}
