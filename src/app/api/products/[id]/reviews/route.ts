import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema = z.object({ rating: z.number().int().min(1).max(5), title: z.string().trim().max(100).optional(), body: z.string().trim().min(10).max(2000) });

export async function GET(_request: NextRequest, context: Context) {
  const { id } = await context.params;
  const reviews = await db.review.findMany({
    where: { productId: id, status: "PUBLISHED" },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, rating: true, title: true, body: true, createdAt: true, user: { select: { name: true } }, orderItemId: true },
  });
  return NextResponse.json({ reviews: reviews.map(r => ({ ...r, verifiedPurchase: Boolean(r.orderItemId), customerName: r.user.name || "JEEVA customer" })) }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
}

export async function POST(request: NextRequest, context: Context) {if(!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in to write a review." }, { status: 401 });
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a rating and a review of at least 10 characters." }, { status: 400 });
  const purchased = await db.orderItem.findFirst({
    where: { productId: id, order: { userId: customer.id, status: "DELIVERED" } },
    orderBy: { order: { placedAt: "desc" } },
    select: { id: true },
  });
  if (!purchased) return NextResponse.json({ error: "Only customers with a delivered purchase can review this product." }, { status: 403 });
  try {
    await db.review.create({ data: { productId: id, userId: customer.id, orderItemId: purchased.id, rating: parsed.data.rating, title: parsed.data.title || null, body: parsed.data.body, status: "PENDING" } });
    return NextResponse.json({ ok: true, message: "Thank you. Your review is awaiting moderation." }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return NextResponse.json({ error: "You have already reviewed this product." }, { status: 409 });
    console.error("Product review submission failed:", error);
    return NextResponse.json({ error: "Unable to submit your review." }, { status: 500 });
  }
}
