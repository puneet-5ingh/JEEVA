import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { withDealPricing } from "@/lib/deals";
import { cardPhotos } from "@/lib/card-colors";

export const runtime = "nodejs";
const schema = z.object({ productId: z.string().min(1).max(100) });

const PAGE = 24;

// ?productId=… → { saved } (product page heart, no list loaded).
// Otherwise one page of the wishlist: ?offset=… (24 per page) → { items, total, hasMore }.
export async function GET(request: NextRequest) {
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in to view your wishlist." }, { status: 401 });
  const productId = request.nextUrl.searchParams.get("productId");
  if (productId) {
    const saved = await db.wishlistItem.findUnique({ where: { userId_productId: { userId: customer.id, productId: productId.slice(0, 100) } }, select: { id: true } });
    return NextResponse.json({ saved: Boolean(saved) }, { headers: { "Cache-Control": "no-store" } });
  }
  const offset = Math.max(0, Math.min(5000, Number.parseInt(request.nextUrl.searchParams.get("offset") ?? "0", 10) || 0));
  const where = { userId: customer.id, product: { status: "ACTIVE" as const, deletedAt: null, category: { isActive: true } } };
  const [items, total] = await Promise.all([
    db.wishlistItem.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: offset,
      take: PAGE,
      include: { product: { include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { colorName: true, colorHex: true, stock: true } } } } },
    }),
    db.wishlistItem.count({ where }),
  ]);
  const priced = new Map((await withDealPricing(items.map((item) => item.product))).map((product) => [product.id, product]));
  return NextResponse.json({
    total,
    hasMore: offset + items.length < total,
    items: items.map(({ id, product: raw, createdAt }) => {
      const product = priced.get(raw.id) ?? raw;
      return {
        id, productId: product.id, title: product.title, slug: product.slug,
        price: product.price.toString(), compareAtPrice: product.compareAtPrice?.toString() ?? null,
        ...cardPhotos(product.media, product.variants), inStock: product.variants.some((variant) => variant.stock > 0),
        badge: product.badge, brandName: product.brand?.name ?? null, isNewArrival: product.isNewArrival,
        ratingAvg: Number(product.ratingAvg), ratingCount: product.ratingCount,
        createdAt,
      };
    }),
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {if(!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in to save wishlist items." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid product." }, { status: 400 });
  const product = await db.product.findFirst({ where: { id: parsed.data.productId, status: "ACTIVE", deletedAt: null, category: { isActive: true } }, select: { id: true } });
  if (!product) return NextResponse.json({ error: "This product is no longer available." }, { status: 404 });
  await db.wishlistItem.upsert({
    where: { userId_productId: { userId: customer.id, productId: product.id } },
    create: { userId: customer.id, productId: product.id },
    update: {},
  });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {if(!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid product." }, { status: 400 });
  await db.wishlistItem.deleteMany({ where: { userId: customer.id, productId: parsed.data.productId } });
  return NextResponse.json({ ok: true });
}
