/**
 * An unpaid online order can be paid again only while its stock is still held for it,
 * so a late payment never sells stock that has gone back on sale.
 */
type RetryOrder = {
  status: string;
  isDemo?: boolean | null;
  payments: { provider: string; status: string; providerOrderId: string | null }[];
  reservations: { status: string; expiresAt: Date | null }[];
};

const PAID = ["PROCESSING", "CAPTURED", "COD_COLLECTED", "PARTIALLY_REFUNDED", "REFUNDED", "COD_PENDING"];

export type PaymentRetry =
  | { state: "none" }
  | { state: "open"; holdUntil: Date; providerOrderId: string }
  | { state: "expired" };

export function paymentRetryState(order: RetryOrder, now = new Date()): PaymentRetry {
  if (order.isDemo || order.status !== "PENDING_CONFIRMATION") return { state: "none" };
  if (order.payments.some((payment) => PAID.includes(payment.status))) return { state: "none" };
  const online = order.payments.find((payment) => payment.provider === "RAZORPAY" && payment.providerOrderId);
  if (!online?.providerOrderId) return { state: "none" };
  const holds = order.reservations.filter((hold) => hold.status === "ACTIVE" && hold.expiresAt && hold.expiresAt > now);
  if (holds.length === 0) return { state: "expired" };
  const holdUntil = new Date(Math.min(...holds.map((hold) => hold.expiresAt!.getTime())));
  return { state: "open", holdUntil, providerOrderId: online.providerOrderId };
}
