import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { paymentRetryState } from "@/lib/order-payment-retry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Reopens the Razorpay payment for the customer's own unpaid order. The amount comes from the
 * order saved on the server; payment is confirmed only by the usual verify step and webhook.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await context.params;
  const order = await db.order.findFirst({
    where: { id, userId: customer.id },
    select: {
      orderNumber: true,
      status: true,
      isDemo: true,
      grandTotal: true,
      payments: { orderBy: { createdAt: "desc" }, select: { provider: true, status: true, providerOrderId: true, amount: true, currency: true } },
      stockReservations: { select: { status: true, expiresAt: true } },
    },
  });
  if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
  const retry = paymentRetryState({ ...order, reservations: order.stockReservations });
  if (retry.state === "expired") {
    return NextResponse.json({ error: "The payment time for this order has ended and its items were released. Please place the order again." }, { status: 409 });
  }
  if (retry.state !== "open") return NextResponse.json({ error: "This order does not need a payment." }, { status: 409 });
  if (!process.env.RAZORPAY_KEY_ID) return NextResponse.json({ error: "Online payments are not available right now." }, { status: 503 });
  const payment = order.payments.find((item) => item.providerOrderId === retry.providerOrderId);
  return NextResponse.json({
    ok: true,
    orderNumber: order.orderNumber,
    razorpay: {
      keyId: process.env.RAZORPAY_KEY_ID,
      orderId: retry.providerOrderId,
      amount: Math.round(Number(payment?.amount ?? order.grandTotal) * 100),
      currency: payment?.currency ?? "INR",
    },
  });
}
