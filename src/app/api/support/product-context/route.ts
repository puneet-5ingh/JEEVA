import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/** What the chat needs to answer "is it in stock / which sizes / which colours" about the product on screen. */
export async function GET(request: Request) {
  const limited = rateLimit(`chat-context:${clientKey(request)}`, 60, 60_000);
  if (!limited.ok) return NextResponse.json({ product: null }, { status: 429 });
  const slug = (new URL(request.url).searchParams.get("slug") ?? "").slice(0, 160);
  if (!slug) return NextResponse.json({ product: null });
  const product = await db.product.findFirst({
    where: { ...publicProductWhere, slug },
    select: { id: true, title: true, variants: { where: { isActive: true }, select: { size: true, colorName: true, stock: true } } },
  });
  if (!product) return NextResponse.json({ product: null });
  const inStock = product.variants.filter((v) => v.stock > 0);
  const ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL", "FREE", "ONE SIZE"];
  const rank = (v: string) => { const i = ORDER.indexOf(v.toUpperCase()); return i === -1 ? 100 + (Number.parseFloat(v) || 0) : i; };
  const uniq = (list: (string | null)[]) => [...new Set(list.filter((x): x is string => Boolean(x)))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  return NextResponse.json(
    {
      product: {
        id: product.id,
        title: product.title,
        inStock: inStock.length > 0,
        // Only a "few left" hint, never exact stock counts.
        fewLeft: inStock.length > 0 && inStock.reduce((n, v) => n + v.stock, 0) <= 5,
        sizes: uniq(inStock.map((v) => v.size)),
        soldOutSizes: uniq(product.variants.filter((v) => v.stock <= 0).map((v) => v.size)).filter((s) => !inStock.some((v) => v.size === s)),
        colors: uniq(inStock.map((v) => v.colorName)),
      },
    },
    { headers: { "Cache-Control": "private, max-age=30" } },
  );
}
