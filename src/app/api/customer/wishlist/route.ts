import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";

export const runtime = "nodejs";
const schema = z.object({ productId: z.string().min(1).max(100) });

export async function GET() {
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in to view your wishlist." }, { status: 401 });
  const items = await db.wishlistItem.findMany({
    where: { userId: customer.id, product: { status: "ACTIVE", deletedAt: null, category: { isActive: true } } },
    orderBy: { createdAt: "desc" },
    include: { product: { include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1 }, variants: { where: { isActive: true }, select: { stock: true } } } } },
  });
  return NextResponse.json({ items: items.map(({ id, product, createdAt }) => ({
    id, productId: product.id, title: product.title, slug: product.slug,
    price: product.price.toString(), compareAtPrice: product.compareAtPrice?.toString() ?? null,
    image: product.media[0]?.url ?? null, inStock: product.variants.some(v => v.stock > 0),
    createdAt,
  })) }, { headers: { "Cache-Control": "no-store" } });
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
