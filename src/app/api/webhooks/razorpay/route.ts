import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { CONFIRM_TX_OPTIONS, confirmCapturedPayment } from "@/lib/payments/confirm-payment";
import { fetchRazorpayPayment, verifyRazorpayWebhookSignature } from "@/lib/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Razorpay server-to-server webhook.
 *
 * Why it exists: the browser callback is the only other way a payment gets
 * confirmed. If the customer closes the tab or the network drops after paying,
 * the money is captured but the order stays unconfirmed. This route closes that gap.
 *
 * Trust model:
 * - Signature (X-Razorpay-Signature, HMAC of the raw body with RAZORPAY_WEBHOOK_SECRET).
 * - The webhook body is never trusted on its own: the payment is re-fetched from
 *   Razorpay and order reference, amount, currency and status are checked again.
 * - Capture goes through the same confirmCapturedPayment() used by the browser
 *   verify route, so both paths are idempotent and cannot deduct stock twice.
 *
 * Retry policy: 500 = Razorpay should retry (transient failure). 200 = final
 * (processed, ignored, or stored for owner review). Every event is stored in
 * WebhookEvent(provider="razorpay", eventId), so duplicates are skipped.
 *
 * Razorpay dashboard: Webhooks → URL https://<domain>/api/webhooks/razorpay,
 * secret = RAZORPAY_WEBHOOK_SECRET, events: payment.captured, payment.failed, order.paid.
 */

const MAX_BODY_BYTES = 64 * 1024;
const PROVIDER = "razorpay";

/** Domain errors that retrying cannot fix. */
const FINAL_CAPTURE_ERRORS = new Set([
  "PAYMENT_ALREADY_LINKED",
  "PAYMENT_NOT_VERIFIABLE",
  "PAYMENT_PROVIDER_MISMATCH",
  "PAYMENT_RECORD_NOT_FOUND",
]);

type PaymentEntity = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  error_description: string | null;
};

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** The payment entity from payment.* and order.paid events, validated for shape only. */
function paymentEntity(payload: unknown): PaymentEntity | null {
  const root = asRecord(asRecord(payload)?.payload);
  const payment = asRecord(asRecord(root?.payment)?.entity);
  if (!payment) return null;
  const { id, order_id, amount, currency, status } = payment;
  if (
    typeof id !== "string" ||
    typeof order_id !== "string" ||
    typeof amount !== "number" ||
    typeof currency !== "string" ||
    typeof status !== "string"
  ) {
    return null;
  }
  return {
    id,
    order_id,
    amount,
    currency,
    status,
    error_description: typeof payment.error_description === "string" ? payment.error_description : null,
  };
}

function toPaise(value: unknown) {
  return Math.round(Number(value) * 100);
}

/** Records a gateway failure without touching a captured or cancelled payment. */
async function recordFailure(payload: unknown) {
  const entity = paymentEntity(payload);
  if (!entity) return;
  const payment = await db.payment.findUnique({
    where: { providerOrderId: entity.order_id },
    select: { id: true, provider: true, status: true },
  });
  if (!payment || payment.provider !== "RAZORPAY") return;
  // Only attempts that are still open. Customers may retry payment on the same
  // Razorpay order, so a failed attempt must not move the row to FAILED.
  if (payment.status !== "CREATED" && payment.status !== "PROCESSING") return;
  await db.payment.update({
    where: { id: payment.id },
    data: {
      failureReason: (entity.error_description ?? "Payment failed at gateway").slice(0, 500),
      providerStatus: "failed",
      lastVerifiedAt: new Date(),
    },
  });
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return reply({ ok: false, error: "Payload too large." }, 413);

  let signatureValid = false;
  try {
    signatureValid = verifyRazorpayWebhookSignature({
      rawBody: raw,
      signature: request.headers.get("x-razorpay-signature")?.trim() ?? "",
    });
  } catch {
    return reply({ ok: false, error: "Webhook not configured." }, 503);
  }
  if (!signatureValid) return reply({ ok: false, error: "Unauthorized." }, 401);

  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return reply({ ok: false, error: "Invalid JSON." }, 400);
  }

  const eventName = asRecord(payload)?.event;
  const type = typeof eventName === "string" ? eventName.slice(0, 120) : "unknown";
  const headerEventId = request.headers.get("x-razorpay-event-id")?.trim();
  const eventId =
    headerEventId && headerEventId.length <= 200
      ? headerEventId
      : createHash("sha256").update(raw).digest("hex");

  let rowId: string | null = null;
  try {
    const row = await db.webhookEvent.create({
      data: { provider: PROVIDER, eventId, type, payload: payload as Prisma.InputJsonValue },
      select: { id: true },
    });
    rowId = row.id;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await db.webhookEvent.findUnique({
        where: { provider_eventId: { provider: PROVIDER, eventId } },
        select: { id: true, processedAt: true },
      });
      if (existing?.processedAt) return reply({ ok: true, duplicate: true });
      rowId = existing?.id ?? null; // Earlier attempt did not finish: process again.
    } else {
      console.error("Razorpay webhook store failed:", error);
      return reply({ ok: false, error: "Temporary error." }, 500);
    }
  }

  // processedAt marks a final outcome. A retryable failure leaves it empty.
  const finish = async (error: string | null) => {
    if (!rowId) return;
    await db.webhookEvent
      .update({ where: { id: rowId }, data: { processedAt: new Date(), error: error ? error.slice(0, 500) : null } })
      .catch(() => undefined);
  };
  const retryLater = async (message: string) => {
    if (rowId) {
      await db.webhookEvent
        .update({ where: { id: rowId }, data: { error: message.slice(0, 500) } })
        .catch(() => undefined);
    }
    return reply({ ok: false, error: "Temporary error." }, 500);
  };

  try {
    if (type === "payment.failed") {
      await recordFailure(payload);
      await finish(null);
      return reply({ ok: true });
    }

    if (type !== "payment.captured" && type !== "order.paid") {
      await finish("Event type not used by JEEVA.");
      return reply({ ok: true, ignored: true });
    }

    const entity = paymentEntity(payload);
    if (!entity) {
      await finish("Payload has no payment entity; stored for review.");
      return reply({ ok: true, ignored: "no payment" });
    }

    const payment = await db.payment.findUnique({
      where: { providerOrderId: entity.order_id },
      select: { id: true, provider: true, amount: true, currency: true },
    });
    if (!payment || payment.provider !== "RAZORPAY") {
      await finish(`No JEEVA payment for Razorpay order ${entity.order_id}.`);
      return reply({ ok: true, ignored: "unknown order" });
    }

    // Do not trust the webhook body alone: fetch the payment again from Razorpay.
    let gateway: Awaited<ReturnType<typeof fetchRazorpayPayment>>;
    try {
      gateway = await fetchRazorpayPayment(entity.id);
    } catch {
      return retryLater("Razorpay payment lookup failed.");
    }

    if (
      gateway.id !== entity.id ||
      gateway.order_id !== entity.order_id ||
      gateway.amount !== toPaise(payment.amount) ||
      gateway.currency !== "INR" ||
      payment.currency !== "INR"
    ) {
      await finish("Gateway payment does not match the JEEVA order (reference, amount or currency). Owner review required.");
      return reply({ ok: false, error: "Payment details do not match." }, 200);
    }

    if (gateway.status !== "captured" || gateway.captured !== true) {
      return retryLater("Payment is not captured yet.");
    }

    try {
      const result = await db.$transaction(
        (tx) =>
          confirmCapturedPayment(tx, {
            paymentRowId: payment.id,
            provider: "RAZORPAY",
            providerPaymentId: gateway.id,
            providerStatus: gateway.status,
            // Webhooks have no browser cart cookie. The cart is cleaned up
            // when the browser verify route runs, if it runs.
            cartToken: null,
          }),
        CONFIRM_TX_OPTIONS,
      );

      if (!result.alreadyVerified) {
        await db.auditLog
          .create({
            data: {
              action: "PAYMENT_CAPTURED",
              entity: "Payment",
              entityId: payment.id,
              after: {
                source: "razorpay-webhook",
                providerPaymentId: gateway.id,
                stockIssue: result.stockIssue,
              } as Prisma.InputJsonValue,
            },
          })
          .catch(() => undefined);
      }

      await finish(null);
      return reply({
        ok: true,
        orderNumber: result.orderNumber,
        alreadyVerified: result.alreadyVerified,
        stockIssue: result.stockIssue,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Processing failed";
      if (FINAL_CAPTURE_ERRORS.has(message)) {
        // Money is captured but the order cannot be confirmed automatically.
        await finish(`Capture not applied (${message}). Refund or manual review required.`);
        return reply({ ok: false, error: "Stored for owner review." }, 200);
      }
      // Transaction conflicts and unknown failures: let Razorpay retry.
      console.error("Razorpay webhook capture failed:", error);
      return retryLater(message);
    }
  } catch (error) {
    console.error("Razorpay webhook processing failed:", error);
    return retryLater("Processing failed.");
  }
}
