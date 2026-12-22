import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { CATEGORY_PAGE_SIZE, categoryTreeIds, loadCategoryCards } from "@/lib/category-products";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// Next page of a category grid, loaded when the shopper scrolls near the end. Public catalogue only.
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const limited = rateLimit(`category-page:${clientKey(request)}`, 120, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  const { slug } = await params;
  const offset = Math.max(0, Math.min(5000, Number.parseInt(new URL(request.url).searchParams.get("offset") ?? "0", 10) || 0));
  const category = await db.category.findFirst({ where: { slug, isActive: true }, select: { id: true } });
  if (!category) return NextResponse.json({ error: "Category not found." }, { status: 404 });
  const ids = await categoryTreeIds(category.id);
  const cards = await loadCategoryCards(ids, { skip: offset, take: CATEGORY_PAGE_SIZE + 1 });
  return NextResponse.json(
    { cards: cards.slice(0, CATEGORY_PAGE_SIZE), hasMore: cards.length > CATEGORY_PAGE_SIZE },
    { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } },
  );
}
