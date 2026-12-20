import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { verifyPaymentStatusToken } from "@/lib/payments/status-token";
import { createOrderTrackingToken } from "@/lib/order-tracking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Post-checkout status for the customer's return page.
 *
 * Trust model: a signed, short-lived status token from checkout creation (or a
 * signed-in customer who owns the order). The response reflects server-side
 * provider verification, never the URL the gateway redirected back with.
 */
export async function POST(request: NextRequest) {
  const limit = rateLimit(`payment:status:${clientKey(request)}`, 40, 60_000);
  if (!limit.ok) return NextResponse.json({ error: "Too many requests." }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } });

  const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
  const token = typeof body?.token === "string" ? body.token : "";
  const claims = token ? verifyPaymentStatusToken(token) : null;
  if (!claims) return NextResponse.json({ error: "This payment link is invalid or has expired." }, { status: 403 });

  const order = await db.order.findUnique({
    where: { orderNumber: claims.orderNumber },
    select: {
      id: true, orderNumber: true, status: true, userId: true, grandTotal: true, placedAt: true,
      payments: {
        where: { provider: "RAZORPAY" },
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, provider: true, status: true, providerStatus: true, providerPaymentId: true },
      },
    },
  });
  if (!order) return NextResponse.json({ error: "This payment link is invalid or has expired." }, { status: 403 });

  // The HMAC-signed token was issued only to the browser that created this
  // checkout, so it is the access credential (works for guests too). A
  // signed-in customer may additionally only read their own orders.
  const customer = await getCustomerSession();
  if (customer && order.userId && order.userId !== customer.id) {
    return NextResponse.json({ error: "You are not authorised to view this order." }, { status: 403 });
  }

  const cartToken = (await cookies()).get("jeeva_cart")?.value ?? null;
  const trackingAllowed = Boolean((customer && order.userId === customer.id) || cartToken);

  const verificationNote: string | null = null;

  const fresh = await db.order.findUnique({
    where: { id: order.id },
    select: {
      orderNumber: true, status: true, grandTotal: true, placedAt: true,
      payments: { orderBy: { createdAt: "desc" }, take: 1, select: { provider: true, status: true, providerStatus: true } },
    },
  });
  const currentPayment = fresh?.payments[0];
  const paid = currentPayment?.status === "CAPTURED";
  const failed = currentPayment?.status === "FAILED";

  return NextResponse.json({
    ok: true,
    orderNumber: fresh?.orderNumber ?? order.orderNumber,
    orderStatus: fresh?.status ?? order.status,
    total: Number(fresh?.grandTotal ?? order.grandTotal),
    gateway: currentPayment?.provider ?? null,
    paymentStatus: currentPayment?.status ?? null,
    providerStatus: currentPayment?.providerStatus ?? null,
    state: paid ? "PAID" : failed ? "FAILED" : "PENDING",
    note: verificationNote,
    // The status ref travels through the gateway's returnUrl (logs, history),
    // so it is short-lived and never upgraded into the long-lived tracking
    // link unless this browser also holds the order's cart / customer session.
    trackingToken: paid && trackingAllowed ? createOrderTrackingToken(order.id, order.placedAt) : null,
  }, { headers: { "Cache-Control": "no-store" } });
}
