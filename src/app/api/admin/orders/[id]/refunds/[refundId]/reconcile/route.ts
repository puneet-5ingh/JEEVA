import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}
function toPaise(value: unknown) {
  return Math.round(Number(value) * 100);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; refundId: string }> },
) {
  const owner = await getOwnerSession();
  if (!owner) return fail("Owner authentication required.", 401);
  const origin = request.headers.get("origin");
  const appUrl = process.env.APP_URL;
  if (!origin || !appUrl) return fail("Request origin could not be verified.", 403);
  try {
    if (new URL(origin).origin !== new URL(appUrl).origin) return fail("Cross-origin request rejected.", 403);
  } catch {
    return fail("Invalid request origin.", 403);
  }

  const { id, refundId } = await context.params;
  const refund = await db.refund.findFirst({
    where: { id: refundId, orderId: id },
    include: {
      payment: true,
      order: { select: { orderNumber: true, email: true, phone: true, userId: true } },
    },
  });
  if (!refund) return fail("Refund not found.", 404);
  const linkedPayment = refund.payment;
  if (refund.status !== "PENDING" || !linkedPayment || linkedPayment.provider !== "RAZORPAY" || !refund.providerRefundId || !linkedPayment.providerPaymentId) {
    return fail("Only pending Razorpay refunds can be reconciled.", 409);
  }

  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return fail("Razorpay credentials are not configured.", 503);

  try {
    const response = await fetch("https://api.razorpay.com/v1/refunds/" + encodeURIComponent(refund.providerRefundId), {
      headers: { Authorization: "Basic " + Buffer.from(keyId + ":" + keySecret).toString("base64") },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok || !data || typeof data !== "object") return fail("Unable to retrieve refund status from Razorpay.", 502);
    const gateway = data as { id?: unknown; payment_id?: unknown; amount?: unknown; status?: unknown };
    if (gateway.id !== refund.providerRefundId || gateway.payment_id !== linkedPayment.providerPaymentId || gateway.amount !== toPaise(refund.amount)) {
      return fail("Razorpay refund details do not match the stored refund.", 409);
    }
    if (gateway.status !== "pending" && gateway.status !== "processed" && gateway.status !== "failed") {
      return fail("Razorpay returned an unsupported refund status.", 502);
    }
    const gatewayStatus = gateway.status as "pending" | "processed" | "failed";
    const nextStatus = gatewayStatus === "processed" ? "PROCESSED" : gatewayStatus === "failed" ? "FAILED" : "PENDING";

    await db.$transaction(async (tx) => {
      const changed = await tx.refund.updateMany({
        where: { id: refund.id, status: "PENDING" },
        data: { status: nextStatus, processedAt: gatewayStatus === "processed" ? new Date() : null },
      });
      if (changed.count !== 1) throw new Error("REFUND_CHANGED");

      if (gatewayStatus !== "pending") {
        const totals = await tx.refund.aggregate({
          where: { paymentId: linkedPayment.id, status: "PROCESSED" },
          _sum: { amount: true },
        });
        const payment = await tx.payment.findUnique({ where: { id: linkedPayment.id } });
        if (payment) {
          const processedPaise = toPaise(totals._sum.amount ?? 0);
          const nextPaymentStatus = processedPaise >= toPaise(payment.amount)
            ? "REFUNDED"
            : processedPaise > 0 ? "PARTIALLY_REFUNDED" : "CAPTURED";
          await tx.payment.update({ where: { id: payment.id }, data: { status: nextPaymentStatus } });
        }

        const notifications = [
          {
            audience: "USER",
            userId: refund.order.userId,
            channel: "EMAIL" as const,
            type: "REFUND_STATUS_UPDATED",
            title: "JEEVA refund status updated",
            body: "Refund for order " + refund.order.orderNumber + " is " + gatewayStatus + ".",
            recipient: refund.order.email,
            status: "PENDING" as const,
            dedupeKey: "refund-reconcile-email-" + refund.id + "-" + gatewayStatus,
            data: { orderId: id, refundId: refund.id, status: gatewayStatus },
          },
          ...(refund.order.phone ? [{
            audience: "USER",
            userId: refund.order.userId,
            channel: "WHATSAPP" as const,
            type: "REFUND_STATUS_UPDATED",
            title: "JEEVA refund status updated",
            body: "Refund for order " + refund.order.orderNumber + " is " + gatewayStatus + ".",
            recipient: refund.order.phone,
            status: "PENDING" as const,
            dedupeKey: "refund-reconcile-whatsapp-" + refund.id + "-" + gatewayStatus,
            data: { orderId: id, refundId: refund.id, status: gatewayStatus },
          }] : []),
        ];
        await tx.notification.createMany({ data: notifications, skipDuplicates: true });
      }

      await tx.auditLog.create({
        data: {
          actorId: owner.id,
          action: "RAZORPAY_REFUND_RECONCILED",
          entity: "Refund",
          entityId: refund.id,
          before: { status: refund.status },
          after: { status: nextStatus, providerRefundId: refund.providerRefundId },
          ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
        },
      });
    });

    return NextResponse.json({ success: true, refundId: refund.id, status: nextStatus });
  } catch (error) {
    if (error instanceof Error && error.message === "REFUND_CHANGED") return fail("Refund changed while reconciling. Refresh and retry.", 409);
    console.error("Refund reconciliation failed:", error);
    return fail("Unable to reconcile refund status.", 500);
  }
}
