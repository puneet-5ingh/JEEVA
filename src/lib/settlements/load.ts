import { db } from "@/lib/db";
import type { LedgerPayment } from "@/lib/settlements/razorpay";

/** Razorpay payments that the file mentions, plus payments captured inside the period. */
export async function loadLedgerForSettlement(ids: string[], period: { from: Date; to: Date }): Promise<LedgerPayment[]> {
  const rows = await db.payment.findMany({
    where: {
      provider: "RAZORPAY",
      OR: [{ providerPaymentId: { in: ids } }, { capturedAt: { gte: period.from, lte: period.to } }],
    },
    select: {
      providerPaymentId: true, amount: true, status: true, capturedAt: true,
      order: { select: { id: true, orderNumber: true } },
      refunds: { where: { status: "PROCESSED" }, select: { amount: true } },
    },
    take: 5000,
  });
  return rows
    .filter((p) => p.providerPaymentId)
    .map((p) => ({
      providerPaymentId: p.providerPaymentId as string,
      orderId: p.order.id,
      orderNumber: p.order.orderNumber,
      amount: Number(p.amount.toString()),
      status: p.status,
      refundedAmount: p.refunds.reduce((total, r) => total + Number(r.amount.toString()), 0),
      capturedAt: p.capturedAt,
    }));
}
