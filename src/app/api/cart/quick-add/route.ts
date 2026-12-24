import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { isSameOriginRequest } from "@/lib/request-origin";

const schema = z.object({ productId: z.string().min(1).max(100), color: z.string().trim().max(80).nullable().optional() });

/**
 * Card bag button. Returns the one variant to add when the choice is unambiguous (a single in-stock
 * variant, for the chosen colour if one is chosen). Otherwise asks the shopper to choose on the product
 * page: a size is never picked for them. The add itself goes through POST /api/cart/items as usual.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const product = await db.product.findFirst({
    where: { id: parsed.data.productId, status: "ACTIVE", deletedAt: null, category: { isActive: true } },
    select: { slug: true, variants: { where: { isActive: true }, select: { id: true, colorName: true, stock: true } } },
  });
  if (!product) return NextResponse.json({ error: "This product is not available." }, { status: 404 });
  const color = parsed.data.color?.toLowerCase() ?? null;
  const pool = color ? product.variants.filter((v) => v.colorName?.trim().toLowerCase() === color) : product.variants;
  const inStock = pool.filter((v) => v.stock > 0);
  if (inStock.length === 0) return NextResponse.json({ error: "Out of stock." }, { status: 409 });
  if (pool.length === 1 && inStock.length === 1) return NextResponse.json({ variantId: inStock[0]!.id });
  return NextResponse.json({ choose: true, href: `/products/${product.slug}${parsed.data.color ? `?color=${encodeURIComponent(parsed.data.color)}` : ""}` });
}
