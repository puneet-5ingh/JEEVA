import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  paymentId: z.string().min(1).max(100),
  returnRequestId: z.string().min(1).max(100).optional(),
  amount: z.number().finite().positive().max(10000000),
  reason: z.string().trim().min(3).max(500),
  confirmManualTransfer: z.boolean().optional(),
  manualReference: z.string().trim().max(120).optional(),
});

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}
function paise(value: unknown) { return Math.round(Number(value) * 100); }

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) return fail("Owner authentication required.", 401);
  const origin = request.headers.get("origin");
  const appUrl = process.env.APP_URL;
  if (!origin || !appUrl) return fail("Request origin could not be verified.", 403);
  try { if (new URL(origin).origin !== new URL(appUrl).origin) return fail("Cross-origin request rejected.", 403); }
  catch { return fail("Invalid request origin.", 403); }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid refund details.", 400);
  const { id: orderId } = await context.params;
  const input = parsed.data;
  const amountPaise = paise(input.amount);
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0 || Math.abs(input.amount * 100 - amountPaise) > 0.00001) return fail("Refund amount must be a valid INR amount with up to two decimals.", 400);

  let reservation: { refundId: string; provider: "RAZORPAY" | "COD"; providerPaymentId: string | null; amount: number; orderNumber: string; email: string; phone: string | null; userId: string | null };
  try {
    reservation = await db.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { payments: true } });
      if (!order) throw new Error("ORDER_NOT_FOUND");
      if (order.isDemo) throw new Error("DEMO_ORDER");
      const payment = order.payments.find((p) => p.id === input.paymentId);
      if (!payment) throw new Error("PAYMENT_NOT_FOUND");
      if (payment.status !== "CAPTURED" && payment.status !== "COD_COLLECTED" && payment.status !== "PARTIALLY_REFUNDED") throw new Error("PAYMENT_NOT_REFUNDABLE");
      if (payment.provider === "COD" && (payment.status !== "COD_COLLECTED" || input.confirmManualTransfer !== true || !input.manualReference?.trim())) throw new Error("COD_CONFIRMATION_REQUIRED");
      if (payment.provider === "RAZORPAY" && !payment.providerPaymentId) throw new Error("GATEWAY_PAYMENT_MISSING");
      if (payment.provider !== "RAZORPAY" && payment.provider !== "COD") throw new Error("PROVIDER_REFUND_NOT_SUPPORTED");
      const isManual = payment.provider === "COD";

      // When a refund is raised against a return, require the exact return to
      // belong to this order and have reached physical receipt/inspection.
      // This keeps return-to-refund audit linkage explicit and prevents refunds
      // against merely requested or rejected returns.
      if (input.returnRequestId) {
        const linkedReturn = await tx.returnRequest.findFirst({
          where: { id: input.returnRequestId, orderItem: { orderId: order.id } },
          select: { id: true, status: true },
        });
        if (!linkedReturn) throw new Error("RETURN_NOT_FOUND");
        if (linkedReturn.status !== "RECEIVED" && linkedReturn.status !== "COMPLETED") throw new Error("RETURN_NOT_INSPECTED");
      }

      const sums = await tx.refund.aggregate({ where: { paymentId: payment.id, status: { in: ["PENDING", "PROCESSED"] } }, _sum: { amount: true } });
      const alreadyRefunded = paise(sums._sum.amount ?? 0);
      const remaining = paise(payment.amount) - alreadyRefunded;
      if (amountPaise > remaining) throw new Error("REFUND_EXCEEDS_BALANCE");

      const refund = await tx.refund.create({
        data: {
          orderId: order.id, paymentId: payment.id, returnRequestId: input.returnRequestId ?? null, amount: input.amount,
          reason: isManual ? input.reason + " | Manual transfer reference: " + input.manualReference!.trim() : input.reason,
          status: isManual ? "PROCESSED" : "PENDING",
          processedAt: isManual ? new Date() : null,
        },
      });
      await tx.auditLog.create({ data: {
        actorId: owner.id, action: payment.provider === "COD" ? "COD_REFUND_RECORDED" : "RAZORPAY_REFUND_REQUESTED",
        entity: "Refund", entityId: refund.id,
        before: { paymentStatus: payment.status, refundedPaise: alreadyRefunded },
        after: { refundStatus: refund.status, amount: input.amount, reason: input.reason, ...(isManual ? { manualReference: input.manualReference } : {}) },
        ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
      }});
      return { refundId: refund.id, provider: payment.provider, providerPaymentId: payment.providerPaymentId, amount: input.amount, orderNumber: order.orderNumber, email: order.email, phone: order.phone, userId: order.userId };
    }, { isolationLevel: "Serializable", maxWait: 10000, timeout: 20000 });
  } catch (error) {
    // Two refunds for the same payment raced: Serializable isolation rejected one.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return fail("Another refund was recorded for this payment at the same time. Refresh and check the remaining balance.", 409);
    }
    const errors: Record<string, { message: string; status: number }> = {
      ORDER_NOT_FOUND: { message: "Order not found.", status: 404 },
      PAYMENT_NOT_FOUND: { message: "Payment record not found.", status: 404 },
      RETURN_NOT_FOUND: { message: "Return request not found for this order.", status: 404 },
      RETURN_NOT_INSPECTED: { message: "A return refund can only be raised after the returned parcel is received and inspected.", status: 409 },
      DEMO_ORDER: { message: "Demo orders are read-only.", status: 409 },
      PAYMENT_NOT_REFUNDABLE: { message: "Only captured payments or collected COD payments can be refunded.", status: 409 },
      PROVIDER_REFUND_NOT_SUPPORTED: { message: "Refunds are not available for this payment method.", status: 409 },
      COD_CONFIRMATION_REQUIRED: { message: "For COD, confirm the actual bank transfer and provide its reference before recording the refund.", status: 409 },
      GATEWAY_PAYMENT_MISSING: { message: "The verified Razorpay payment reference is missing.", status: 409 },
      REFUND_EXCEEDS_BALANCE: { message: "Refund amount exceeds the remaining refundable balance.", status: 409 },
    };
    const reason = error instanceof Error ? error.message : "";
    const known = errors[reason];
    if (!known) console.error("Refund reservation failed:", error);
    return fail(known?.message ?? "Unable to create refund.", known?.status ?? 500);
  }

  if (reservation.provider === "RAZORPAY") {
    try {
      const keyId = process.env.RAZORPAY_KEY_ID?.trim();
      const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
      if (!keyId || !keySecret || !reservation.providerPaymentId) throw new Error("RAZORPAY_NOT_CONFIGURED");
      const response = await fetch("https://api.razorpay.com/v1/payments/" + encodeURIComponent(reservation.providerPaymentId) + "/refund", {
        method: "POST",
        headers: {
          Authorization: "Basic " + Buffer.from(keyId + ":" + keySecret).toString("base64"),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ amount: amountPaise, notes: { jeeva_order: reservation.orderNumber, jeeva_refund: reservation.refundId } }),
        cache: "no-store",
        signal: AbortSignal.timeout(15000),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok || !data || typeof data !== "object") throw new Error("RAZORPAY_REFUND_FAILED");
      const result = data as { id?: unknown; amount?: unknown; status?: unknown };
      if (typeof result.id !== "string" || result.amount !== amountPaise || (result.status !== "processed" && result.status !== "pending")) throw new Error("INVALID_RAZORPAY_REFUND_RESPONSE");
      const providerRefundId = result.id as string;
      const gatewayStatus = result.status as "processed" | "pending";
      const processed = gatewayStatus === "processed";
      await db.$transaction(async (tx) => {
        await tx.refund.update({ where: { id: reservation.refundId }, data: { providerRefundId, status: processed ? "PROCESSED" : "PENDING", processedAt: processed ? new Date() : null } });
        if (processed) {
          const totals = await tx.refund.aggregate({ where: { paymentId: input.paymentId, status: "PROCESSED" }, _sum: { amount: true } });
        const payment = await tx.payment.findUnique({ where: { id: input.paymentId } });
        if (payment) {
          const refunded = paise(totals._sum.amount ?? 0);
          await tx.payment.update({ where: { id: payment.id }, data: { status: refunded >= paise(payment.amount) ? "REFUNDED" : "PARTIALLY_REFUNDED" } });
        }
        }
        await tx.auditLog.create({ data: { actorId: owner.id, action: "RAZORPAY_REFUND_SUBMITTED", entity: "Refund", entityId: reservation.refundId, after: { providerRefundId, gatewayStatus }, ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null } });
        await tx.notification.create({ data: { audience: "USER", userId: reservation.userId, channel: "EMAIL", type: "REFUND_INITIATED", title: "JEEVA refund update", body: "A refund of ₹" + reservation.amount.toFixed(2) + " has been submitted for order " + reservation.orderNumber + ".", recipient: reservation.email, status: "PENDING", dedupeKey: "refund-" + reservation.refundId, data: { orderId, refundId: reservation.refundId, providerRefundId, status: gatewayStatus } } });
      });
      if (reservation.phone) await db.notification.create({ data: { audience: "USER", userId: reservation.userId, channel: "WHATSAPP", type: "REFUND_INITIATED", title: "JEEVA refund update", body: "Refund of INR " + reservation.amount.toFixed(2) + " submitted for order " + reservation.orderNumber + ". Status: " + gatewayStatus + ".", recipient: reservation.phone, status: "PENDING", dedupeKey: "refund-whatsapp-" + reservation.refundId, data: { orderId, refundId: reservation.refundId, status: result.status } } });
      return NextResponse.json({ success: true, refundId: reservation.refundId, providerRefundId, status: gatewayStatus });
    } catch (error) {
      console.error("Razorpay refund submission failed:", error);
      await db.refund.update({ where: { id: reservation.refundId }, data: { status: "FAILED", reason: input.reason + " | Gateway submission failed; verify Razorpay dashboard before retrying." } }).catch((dbError) => console.error("Refund failure state update failed:", dbError));
      return fail("Razorpay refund could not be confirmed. Check the Razorpay dashboard before retrying to avoid a duplicate refund.", 502);
    }
  }

  await db.$transaction(async (tx) => {
    const totals = await tx.refund.aggregate({ where: { paymentId: input.paymentId, status: { in: ["PENDING", "PROCESSED"] } }, _sum: { amount: true } });
    const payment = await tx.payment.findUnique({ where: { id: input.paymentId } });
    if (payment) {
      const refunded = paise(totals._sum.amount ?? 0);
      await tx.payment.update({ where: { id: payment.id }, data: { status: refunded >= paise(payment.amount) ? "REFUNDED" : "PARTIALLY_REFUNDED" } });
    }
    await tx.notification.create({ data: { audience: "USER", userId: reservation.userId, channel: "EMAIL", type: "REFUND_PROCESSED", title: "JEEVA refund recorded", body: "A manual refund of ₹" + reservation.amount.toFixed(2) + " has been recorded for order " + reservation.orderNumber + ".", recipient: reservation.email, status: "PENDING", dedupeKey: "refund-" + reservation.refundId, data: { orderId, refundId: reservation.refundId, status: "PROCESSED" } } });
  });
  if (reservation.phone) await db.notification.create({ data: { audience: "USER", userId: reservation.userId, channel: "WHATSAPP", type: "REFUND_PROCESSED", title: "JEEVA refund recorded", body: "Manual refund of INR " + reservation.amount.toFixed(2) + " recorded for order " + reservation.orderNumber + ".", recipient: reservation.phone, status: "PENDING", dedupeKey: "refund-whatsapp-" + reservation.refundId, data: { orderId, refundId: reservation.refundId, status: "PROCESSED" } } });
  return NextResponse.json({ success: true, refundId: reservation.refundId, status: "PROCESSED", message: "Manual refund recorded based on your confirmation." });
}
