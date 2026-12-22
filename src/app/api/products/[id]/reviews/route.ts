import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { isOwnReviewPhoto, MAX_REVIEW_PHOTOS } from "@/lib/review-photos";

export const runtime = "nodejs";
type Context = { params: Promise<{ id: string }> };
const schema = z.object({ rating: z.number().int().min(1).max(5), title: z.string().trim().max(100).optional(), body: z.string().trim().min(10).max(2000), photos: z.array(z.string().max(500)).max(MAX_REVIEW_PHOTOS).optional() });

export async function GET(_request: NextRequest, context: Context) {
  const { id } = await context.params;
  const [reviews, groups] = await Promise.all([
    db.review.findMany({
      where: { productId: id, status: "PUBLISHED" },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, rating: true, title: true, body: true, photos: true, createdAt: true, user: { select: { name: true } }, orderItemId: true },
    }),
    db.review.groupBy({ by: ["rating"], where: { productId: id, status: "PUBLISHED" }, _count: { _all: true } }),
  ]);
  // Rating breakdown over every published review (not just the 50 shown).
  const distribution: Record<string, number> = { "5": 0, "4": 0, "3": 0, "2": 0, "1": 0 };
  for (const group of groups) distribution[String(group.rating)] = group._count._all;
  const count = groups.reduce((sum, group) => sum + group._count._all, 0);
  const average = count ? groups.reduce((sum, group) => sum + group.rating * group._count._all, 0) / count : 0;
  // Show only the first name, so reviews never expose a customer's full name.
  const firstName = (name: string | null) => (name ?? "").trim().split(/\s+/)[0] || "JEEVA customer";
  return NextResponse.json({
    summary: { count, average: Math.round(average * 10) / 10, distribution },
    reviews: reviews.map(({ user, orderItemId, ...r }) => ({ ...r, verifiedPurchase: Boolean(orderItemId), customerName: firstName(user.name) })),
  }, { headers: { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" } });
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
  const photos = [...new Set(parsed.data.photos ?? [])];
  if (photos.some((url) => !isOwnReviewPhoto(url, customer.id))) return NextResponse.json({ error: "Please upload your photos again." }, { status: 400 });
  try {
    await db.review.create({ data: { productId: id, userId: customer.id, orderItemId: purchased.id, rating: parsed.data.rating, title: parsed.data.title || null, body: parsed.data.body, photos, status: "PENDING" } });
    return NextResponse.json({ ok: true, message: "Thank you. Your review is awaiting moderation." }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return NextResponse.json({ error: "You have already reviewed this product." }, { status: 409 });
    console.error("Product review submission failed:", error);
    return NextResponse.json({ error: "Unable to submit your review." }, { status: 500 });
  }
}
