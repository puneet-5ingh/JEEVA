import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { resolveCoupon } from "@/lib/coupon-service";
import { toPaise } from "@/lib/money";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Razorpay Magic Checkout "URL for get promotions".
// Public endpoint (Magic Checkout calls it without auth). Returns only coupon codes
// that are active now and valid for the order. No customer or order data is returned.
const querySchema = z.object({
  order_id: z.string().trim().min(4).max(40).regex(/^[A-Za-z0-9-]+$/),
});

function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0", "X-Content-Type-Options": "nosniff" },
  });
}

export async function GET(request: NextRequest) {
  const limit = rateLimit(`${clientKey(request)}:magic-get-promotions`, 120, 15 * 60 * 1000);
  if (!limit.ok) return json({ failure_code: "RATE_LIMITED", failure_reason: "Too many requests." }, 429);

  const parsed = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return json({ promotions: [] });

  // order_id is the Razorpay receipt, which JEEVA sets to the order number.
  const order = await db.order.findFirst({
    where: { orderNumber: parsed.data.order_id },
    select: { subtotal: true, shippingTotal: true, email: true, userId: true },
  });
  if (!order) return json({ promotions: [] });

  const now = new Date();
  const coupons = await db.coupon.findMany({
    where: { isActive: true, isDemo: false, startsAt: { lte: now }, endsAt: { gte: now } },
    orderBy: { endsAt: "asc" },
    take: 25,
    select: { code: true },
  });

  const promotions: { code: string; summary: string }[] = [];
  for (const coupon of coupons) {
    const result = await resolveCoupon(db, {
      code: coupon.code,
      subtotalPaise: toPaise(order.subtotal),
      shippingPaise: toPaise(order.shippingTotal),
      userId: order.userId,
      email: order.email,
      now,
    });
    if (result.ok) promotions.push({ code: result.code, summary: result.label });
  }
  return json({ promotions });
}
