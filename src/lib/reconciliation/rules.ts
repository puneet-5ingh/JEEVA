export type Severity = "HIGH" | "MEDIUM" | "LOW";

export type Finding = { code: string; severity: Severity; orderId: string | null; reference: string; detail: string };

export type RecRefund = { status: string; amount: number; createdAt: Date };
export type RecPayment = { status: string; amount: number; updatedAt: Date; capturedAt?: Date | null; refunds: RecRefund[] };
export type RecShipment = { status: string; lastSyncedAt: Date | null; hasRemittanceLine: boolean; /** false when no courier booking or AWB exists */ booked?: boolean };
export type RecItem = { supplierAccruedAt: Date | null; accrualCount: number; reversalCount: number; returnStatuses: string[] };
export type RecOrder = { id: string; orderNumber: string; status: string; payments: RecPayment[]; shipments: RecShipment[]; items: RecItem[] };
export type RecRemittance = { id: string; reference: string; collectedTotal: number; deductionTotal: number; netAmount: number; lines: { collectedAmount: number; deduction: number }[] };

export const REC_THRESHOLDS = { refundStaleHours: 48, trackingStaleHours: 72, codRemitDays: 7 };

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const EPS = 0.01;

const FULFILLED_OR_LATER = ["CONFIRMED", "PROCESSING", "PACKING", "SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED", "PARTIALLY_FULFILLED", "FULFILLED", "RETURN_REQUESTED", "RETURNED"];
const PAYMENT_RECORDED = ["CAPTURED", "PARTIALLY_REFUNDED", "REFUNDED", "COD_PENDING", "COD_COLLECTED"];
const MONEY_HELD = ["CAPTURED", "PARTIALLY_REFUNDED", "COD_COLLECTED"];
const LIVE_SHIPMENT_STATUSES = ["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"];
const TRACKING_LIVE = ["PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY"];
const SHIPPED_ORDER_STATUSES = ["SHIPPED", "OUT_FOR_DELIVERY", "DELIVERED"];
const OPEN_ORDER_STATUSES = ["CONFIRMED", "PROCESSING", "PACKING", "SHIPPED", "OUT_FOR_DELIVERY"];

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

/** Checks one order. Read-only: it reports, never changes money, stock or status. */
export function reconcileOrder(order: RecOrder, now: Date): Finding[] {
  const out: Finding[] = [];
  const add = (code: string, severity: Severity, detail: string) =>
    out.push({ code, severity, orderId: order.id, reference: order.orderNumber, detail });
  const nowMs = now.getTime();

  // Payments and refunds
  if (FULFILLED_OR_LATER.includes(order.status) && !order.payments.some((p) => PAYMENT_RECORDED.includes(p.status))) {
    add("NO_PAYMENT_RECORD", "HIGH", `Order is ${order.status} but has no payment record.`);
  }
  for (const payment of order.payments) {
    const processed = sum(payment.refunds.filter((r) => r.status === "PROCESSED").map((r) => r.amount));
    const notFailed = sum(payment.refunds.filter((r) => r.status !== "FAILED").map((r) => r.amount));
    if (order.status === "CANCELLED" && MONEY_HELD.includes(payment.status) && payment.amount - processed > EPS) {
      add("CANCELLED_WITH_MONEY_HELD", "HIGH", `Cancelled order still holds ${(payment.amount - processed).toFixed(2)} INR from a ${payment.status} payment.`);
    }
    if (notFailed > payment.amount + EPS) {
      add("REFUNDS_EXCEED_PAYMENT", "HIGH", `Refunds total ${notFailed.toFixed(2)} INR on a payment of ${payment.amount.toFixed(2)} INR.`);
    }
    if (payment.refunds.some((r) => r.status === "FAILED")) {
      add("REFUND_FAILED", "HIGH", "A refund failed and needs review.");
    }
    for (const refund of payment.refunds) {
      if (refund.status === "PENDING" && nowMs - refund.createdAt.getTime() > REC_THRESHOLDS.refundStaleHours * HOUR_MS) {
        add("REFUND_STALE", "MEDIUM", `A refund of ${refund.amount.toFixed(2)} INR has been pending for more than ${REC_THRESHOLDS.refundStaleHours} hours.`);
      }
    }
    if (payment.status === "REFUNDED" && processed + EPS < payment.amount) {
      add("PAYMENT_STATUS_MISMATCH", "MEDIUM", "Payment is marked refunded, but processed refunds do not cover the amount.");
    }
    if (payment.status === "CAPTURED" && payment.amount > 0 && processed + EPS >= payment.amount) {
      add("PAYMENT_STATUS_MISMATCH", "MEDIUM", "Payment is still captured, but processed refunds cover the full amount.");
    }
    if (payment.status === "COD_COLLECTED" && nowMs - (payment.capturedAt ?? payment.updatedAt).getTime() > REC_THRESHOLDS.codRemitDays * DAY_MS && !order.shipments.some((s) => s.hasRemittanceLine)) {
      add("COD_NOT_REMITTED", "MEDIUM", `COD cash was collected more than ${REC_THRESHOLDS.codRemitDays} days ago with no remittance line.`);
    }
  }

  // Shipments
  const live = order.shipments.filter((s) => s.status !== "CANCELLED");
  if (SHIPPED_ORDER_STATUSES.includes(order.status) && live.length === 0) {
    add("SHIPPED_WITHOUT_SHIPMENT", "HIGH", `Order is ${order.status} but has no active shipment.`);
  }
  if (order.status === "CANCELLED") {
    for (const s of order.shipments) {
      if (s.status === "CREATED" && s.booked === false) continue; // never handed to a courier
      if (!["CANCELLED", "RETURNED_TO_SENDER", "RTO_DELIVERED", "LOST", "DAMAGED"].includes(s.status)) {
        add("CANCELLED_WITH_LIVE_SHIPMENT", "HIGH", `Cancelled order has a shipment still in ${s.status}.`);
      }
    }
  }
  if (live.length > 0 && live.every((s) => s.status === "DELIVERED") && OPEN_ORDER_STATUSES.includes(order.status)) {
    add("DELIVERED_NOT_REFLECTED", "MEDIUM", `All shipments are delivered, but the order is still ${order.status}.`);
  }
  if (order.status === "DELIVERED" && live.some((s) => LIVE_SHIPMENT_STATUSES.includes(s.status))) {
    add("ORDER_DELIVERED_SHIPMENT_OPEN", "MEDIUM", "Order is delivered, but a shipment is still open.");
  }
  for (const s of live) {
    if (TRACKING_LIVE.includes(s.status) && (!s.lastSyncedAt || nowMs - s.lastSyncedAt.getTime() > REC_THRESHOLDS.trackingStaleHours * HOUR_MS)) {
      add("TRACKING_STALE", "LOW", `Shipment is ${s.status} with no courier update for ${REC_THRESHOLDS.trackingStaleHours}+ hours.`);
    }
  }

  // Supplier ledger
  for (const item of order.items) {
    if (item.supplierAccruedAt && item.accrualCount === 0) {
      add("ACCRUAL_MISSING", "HIGH", "Supplier accrual is marked done, but no ledger entry exists.");
    }
    if (item.returnStatuses.includes("COMPLETED") && item.accrualCount > 0 && item.reversalCount === 0) {
      add("RETURN_WITHOUT_REVERSAL", "MEDIUM", "A completed return has no supplier reversal. Check the supplier ledger.");
    }
  }
  return out;
}

/** COD remittance arithmetic: lines must add up to the batch totals, and net = collected - deductions. */
export function reconcileRemittance(r: RecRemittance): Finding[] {
  const out: Finding[] = [];
  const add = (code: string, detail: string) => out.push({ code, severity: "HIGH", orderId: null, reference: r.reference, detail });
  const lineCollected = sum(r.lines.map((l) => l.collectedAmount));
  const lineDeduction = sum(r.lines.map((l) => l.deduction));
  if (Math.abs(lineCollected - r.collectedTotal) > EPS) add("REMITTANCE_COLLECTED_MISMATCH", `Lines total ${lineCollected.toFixed(2)} INR, batch says ${r.collectedTotal.toFixed(2)} INR.`);
  if (Math.abs(lineDeduction - r.deductionTotal) > EPS) add("REMITTANCE_DEDUCTION_MISMATCH", `Line deductions total ${lineDeduction.toFixed(2)} INR, batch says ${r.deductionTotal.toFixed(2)} INR.`);
  if (Math.abs(r.collectedTotal - r.deductionTotal - r.netAmount) > EPS) add("REMITTANCE_NET_MISMATCH", `Net ${r.netAmount.toFixed(2)} INR does not equal collected minus deductions.`);
  return out;
}

export const FINDING_LABELS: Record<string, string> = {
  NO_PAYMENT_RECORD: "No payment record",
  CANCELLED_WITH_MONEY_HELD: "Cancelled, money still held",
  REFUNDS_EXCEED_PAYMENT: "Refunds exceed payment",
  REFUND_FAILED: "Refund failed",
  REFUND_STALE: "Refund pending too long",
  PAYMENT_STATUS_MISMATCH: "Payment status mismatch",
  COD_NOT_REMITTED: "COD not remitted",
  SHIPPED_WITHOUT_SHIPMENT: "Shipped without shipment",
  CANCELLED_WITH_LIVE_SHIPMENT: "Cancelled with live shipment",
  DELIVERED_NOT_REFLECTED: "Delivered, order not updated",
  ORDER_DELIVERED_SHIPMENT_OPEN: "Delivered, shipment still open",
  TRACKING_STALE: "Tracking not updating",
  ACCRUAL_MISSING: "Supplier accrual missing",
  RETURN_WITHOUT_REVERSAL: "Return without supplier reversal",
  REMITTANCE_COLLECTED_MISMATCH: "Remittance collected total",
  REMITTANCE_DEDUCTION_MISMATCH: "Remittance deduction total",
  REMITTANCE_NET_MISMATCH: "Remittance net amount",
};
