import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import { withDealPricing } from "@/lib/deals";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const STOP = new Set(["a", "an", "the", "for", "me", "i", "want", "need", "show", "find", "chahiye", "dikhao", "do", "hai", "koi", "ek", "mujhe", "please", "pls", "kya", "ka", "ki", "ke", "wala", "wali"]);

/** Chat product finder: every meaningful word must match the title, tags, brand, category or a colour. Up to 3 results. */
export async function GET(request: Request) {
  const limited = rateLimit(`chat-products:${clientKey(request)}`, 40, 60_000);
  if (!limited.ok) return NextResponse.json({ products: [] }, { status: 429 });
  const q = (new URL(request.url).searchParams.get("q") ?? "").toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, " ").slice(0, 80);
  const words = [...new Set(q.split(/\s+/).filter((w) => w.length >= 2 && !STOP.has(w)))].slice(0, 5);
  if (!words.length) return NextResponse.json({ products: [] });
  const wordMatch = (w: string): Prisma.ProductWhereInput => ({
    OR: [
      { title: { contains: w, mode: "insensitive" } },
      { tags: { has: w } },
      { brand: { name: { contains: w, mode: "insensitive" } } },
      { category: { name: { contains: w, mode: "insensitive" } } },
      { variants: { some: { isActive: true, colorName: { contains: w, mode: "insensitive" } } } },
    ],
  });
  const rows = await db.product.findMany({
    where: { ...publicProductWhere, AND: words.map(wordMatch) },
    orderBy: [{ isBestSeller: "desc" }, { salesCount: "desc" }, { createdAt: "desc" }],
    take: 3,
    select: { id: true, slug: true, title: true, price: true, compareAtPrice: true, sellerId: true, media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
  });
  const priced = await withDealPricing(rows);
  return NextResponse.json(
    { products: priced.map((row) => ({ slug: row.slug, title: row.title, price: Number(row.price.toString()), image: row.media[0]?.url ?? null })) },
    { headers: { "Cache-Control": "private, max-age=30" } },
  );
}
