import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/lib/db";
import { createOrderTrackingToken } from "@/lib/order-tracking";
import { CONFIRM_TX_OPTIONS, confirmCapturedPayment } from "@/lib/payments/confirm-payment";
import {
  fetchRazorpayPayment,
  verifyRazorpayPaymentSignature,
} from "@/lib/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  razorpay_order_id: z.string().min(1).max(100),
  razorpay_payment_id: z.string().min(1).max(100),
  razorpay_signature: z.string().regex(/^[a-f0-9]{64}$/i),
});

function response(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

function toPaise(value: unknown) {
  return Math.round(Number(value) * 100);
}

function isUniqueError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function POST(request: NextRequest) {
  const parsed = schema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsed.success) {
    return response("Invalid payment verification details.", 400);
  }

  const {
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: razorpayPaymentId,
    razorpay_signature: razorpaySignature,
  } = parsed.data;

  try {
    // Verify the cryptographic signature before trusting the payment ID.
    const signatureValid = verifyRazorpayPaymentSignature({
      orderId: razorpayOrderId,
      paymentId: razorpayPaymentId,
      signature: razorpaySignature,
    });

    if (!signatureValid) {
      return response("Payment signature verification failed.", 400);
    }

    const payment = await db.payment.findUnique({
      where: { providerOrderId: razorpayOrderId },
      include: {
        order: {
          include: {
            items: true,
          },
        },
      },
    });

    if (!payment || payment.provider !== "RAZORPAY") {
      return response("Payment order was not found.", 404);
    }

    // Idempotent response: a verified payment must never deduct stock twice.
    if (payment.status === "CAPTURED") {
      if (payment.providerPaymentId !== razorpayPaymentId) {
        return response("This order is already linked to another payment.", 409);
      }

      return NextResponse.json({
        ok: true,
        alreadyVerified: true,
        orderNumber: payment.order.orderNumber,
        paymentStatus: "CAPTURED",
        orderStatus: payment.order.status,
        trackingToken: createOrderTrackingToken(payment.order.id, payment.order.placedAt),
      });
    }

    if (payment.status !== "CREATED" && payment.status !== "PROCESSING") {
      return response("This payment cannot be verified in its current state.", 409);
    }

    // Independently fetch the payment from Razorpay.
    const gatewayPayment = await fetchRazorpayPayment(razorpayPaymentId);

    if (
      gatewayPayment.order_id !== razorpayOrderId ||
      gatewayPayment.amount !== toPaise(payment.amount) ||
      gatewayPayment.currency !== payment.currency ||
      gatewayPayment.currency !== "INR"
    ) {
      return response("Payment details do not match this order.", 400);
    }

    if (
      gatewayPayment.status !== "captured" ||
      gatewayPayment.captured !== true
    ) {
      return response(
        "Payment has not been captured yet. Please wait and check your payment status.",
        409,
      );
    }

    const cartToken = (await cookies()).get("jeeva_cart")?.value;

    // Shared lifecycle (unchanged Razorpay behaviour): capture, stock check,
    // inventory deduction, parcels, owner alerts, cart cleanup.
    const result = await db.$transaction(
      (tx) => confirmCapturedPayment(tx, {
        paymentRowId: payment.id,
        provider: "RAZORPAY",
        providerPaymentId: razorpayPaymentId,
        providerStatus: gatewayPayment.status,
        cartToken,
      }),
      CONFIRM_TX_OPTIONS,
    );

    if (result.stockIssue) {
      return NextResponse.json(
        {
          ok: true,
          paymentStatus: "CAPTURED",
          orderStatus: result.orderStatus,
          orderNumber: result.orderNumber,
          needsReview: true,
          trackingToken: createOrderTrackingToken(payment.order.id, payment.order.placedAt),
          message:
            "Payment received. Your order needs a stock review before confirmation. Please contact JEEVA support.",
        },
        { status: 200 },
      );
    }

    return NextResponse.json({
      ok: true,
      alreadyVerified: result.alreadyVerified,
      trackingToken: createOrderTrackingToken(payment.order.id, payment.order.placedAt),
      paymentStatus: "CAPTURED",
      orderStatus: result.orderStatus,
      orderNumber: result.orderNumber,
      message: "Payment verified and order confirmed successfully.",
    });
  } catch (error) {
    if (error instanceof Error) {
      const messages: Record<string, string> = {
        RAZORPAY_NOT_CONFIGURED: "Online payment verification is not configured.",
        RAZORPAY_PAYMENT_LOOKUP_FAILED: "Unable to confirm payment with Razorpay. Please retry.",
        INVALID_RAZORPAY_PAYMENT_ID: "Invalid Razorpay payment reference.",
        INVALID_RAZORPAY_PAYMENT_RESPONSE: "Razorpay returned an invalid payment response.",
        PAYMENT_RECORD_NOT_FOUND: "Payment record was not found.",
        PAYMENT_ALREADY_LINKED: "This order is already linked to another payment.",
        PAYMENT_NOT_VERIFIABLE: "This payment is no longer eligible for verification.",
        PAYMENT_PROVIDER_MISMATCH: "Payment order was not found.",
        INVENTORY_CHANGED_DURING_PAYMENT:
          "Payment was received, but inventory changed during confirmation. Please contact support.",
      };

      const knownMessage = messages[error.message];

      if (knownMessage) {
        return response(knownMessage, 409);
      }
    }

    if (isUniqueError(error)) {
      return response(
        "This payment is already being processed. Please check your order status.",
        409,
      );
    }

    console.error("Razorpay payment verification error:", error);

    return response(
      "Unable to complete payment verification. Please contact support before retrying payment.",
      500,
    );
  }
}

