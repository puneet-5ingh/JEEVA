import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { resolveCoupon } from "@/lib/coupon-service";
import { toPaise } from "@/lib/money";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Razorpay Magic Checkout "URL for apply promotions".
// Validates the code only. It does NOT redeem the coupon; redemption still happens
// in the order placement flow. Returns the discount amount in paise.
const schema = z.object({
  order_id: z.string().trim().min(4).max(40).regex(/^[A-Za-z0-9-]+$/),
  code: z.string().trim().min(3).max(32),
});

function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0", "X-Content-Type-Options": "nosniff" },
  });
}

async function applyPromotion(input: { order_id: string; code: string }) {
  const order = await db.order.findFirst({
    where: { orderNumber: input.order_id },
    select: { orderNumber: true, subtotal: true, shippingTotal: true, email: true, userId: true },
  });
  if (!order) return json({ failure_code: "INVALID_PROMOTION", failure_reason: "Order not found." });

  const result = await resolveCoupon(db, {
    code: input.code,
    subtotalPaise: toPaise(order.subtotal),
    shippingPaise: toPaise(order.shippingTotal),
    userId: order.userId,
    email: order.email,
  });
  if (!result.ok) return json({ failure_code: "INVALID_PROMOTION", failure_reason: result.reason });

  return json({
    promotion: {
      reference_id: `${order.orderNumber}:${result.code}`,
      code: result.code,
      type: "coupon",
      value: result.discountPaise + result.shippingDiscountPaise,
      value_type: "fixed_amount",
      description: result.label,
    },
  });
}

export async function GET(request: NextRequest) {
  const limit = rateLimit(`${clientKey(request)}:magic-apply-promotions`, 120, 15 * 60 * 1000);
  if (!limit.ok) return json({ failure_code: "RATE_LIMITED", failure_reason: "Too many requests." }, 429);
  const parsed = schema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return json({ failure_code: "INVALID_PROMOTION", failure_reason: "Invalid request." });
  return applyPromotion(parsed.data);
}

export async function POST(request: NextRequest) {
  const limit = rateLimit(`${clientKey(request)}:magic-apply-promotions`, 120, 15 * 60 * 1000);
  if (!limit.ok) return json({ failure_code: "RATE_LIMITED", failure_reason: "Too many requests." }, 429);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ failure_code: "INVALID_PROMOTION", failure_reason: "Invalid request." });
  return applyPromotion(parsed.data);
}
