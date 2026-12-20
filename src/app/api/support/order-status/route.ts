import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { isSameOriginRequest } from "@/lib/request-origin";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const schema = z.object({
  orderNumber: z.string().trim().min(4).max(40).regex(/^[A-Za-z0-9-]+$/),
  email: z.string().trim().max(120).regex(EMAIL_SHAPE),
});

function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" },
  });
}

/**
 * Chatbot order lookup. Needs BOTH the order number and the email the order was placed with.
 * Returns only customer-safe status: no address, phone, payment or internal notes.
 */
export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return json({ ok: false, error: "Cross-origin request rejected." }, 403);

  const limit = rateLimit(`${clientKey(request)}:support-order-status`, 6, 15 * 60 * 1000);
  if (!limit.ok) return json({ ok: false, error: "Too many attempts. Please try again later." }, 429);

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ ok: false, error: "Enter a valid order number and email." }, 400);

  const { orderNumber, email } = parsed.data;
  const order = await db.order.findFirst({
    where: {
      orderNumber: { equals: orderNumber, mode: "insensitive" },
      email: { equals: email, mode: "insensitive" },
    },
    select: {
      orderNumber: true,
      status: true,
      placedAt: true,
      estimatedDeliveryAt: true,
      items: { select: { titleSnapshot: true, quantity: true } },
      shipments: {
        select: { courier: true, status: true, trackingUrl: true, estimatedDeliveryAt: true, deliveredAt: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  // Same message whether the order number or the email is wrong, so the route cannot be used to find orders.
  if (!order) return json({ ok: false, error: "No order matches that number and email." }, 404);

  return json({
    ok: true,
    order: {
      orderNumber: order.orderNumber,
      status: order.status,
      placedAt: order.placedAt,
      estimatedDeliveryAt: order.estimatedDeliveryAt,
      items: order.items.map((item) => ({ title: item.titleSnapshot, quantity: item.quantity })),
      shipments: order.shipments.map((shipment) => ({
        courier: shipment.courier,
        status: shipment.status,
        trackingUrl: shipment.trackingUrl,
        estimatedDeliveryAt: shipment.estimatedDeliveryAt,
        deliveredAt: shipment.deliveredAt,
      })),
    },
  });
}
