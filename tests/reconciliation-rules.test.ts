import { describe, expect, it } from "vitest";
import { FINDING_LABELS, reconcileOrder, reconcileRemittance, type RecOrder } from "@/lib/reconciliation/rules";

const now = new Date("2026-12-19T12:00:00Z");
const base = (over: Partial<RecOrder> = {}): RecOrder => ({
  id: "o1", orderNumber: "JV-1", status: "DELIVERED",
  payments: [{ status: "CAPTURED", amount: 1000, updatedAt: now, refunds: [] }],
  shipments: [{ status: "DELIVERED", lastSyncedAt: now, hasRemittanceLine: false }],
  items: [{ supplierAccruedAt: now, accrualCount: 1, reversalCount: 0, returnStatuses: [] }],
  ...over,
});
const codes = (o: RecOrder) => reconcileOrder(o, now).map((f) => f.code);

describe("order reconciliation", () => {
  it("is clean for a healthy delivered order", () => {
    expect(codes(base())).toEqual([]);
  });
  it("flags a fulfilled order with no payment record", () => {
    expect(codes(base({ payments: [] }))).toContain("NO_PAYMENT_RECORD");
  });
  it("flags a cancelled order that still holds money", () => {
    expect(codes(base({ status: "CANCELLED" }))).toContain("CANCELLED_WITH_MONEY_HELD");
  });
  it("does not flag a cancelled order once the money is fully refunded", () => {
    const o = base({ status: "CANCELLED", payments: [{ status: "REFUNDED", amount: 1000, updatedAt: now, refunds: [{ status: "PROCESSED", amount: 1000, createdAt: now }] }] });
    expect(codes(o)).not.toContain("CANCELLED_WITH_MONEY_HELD");
  });
  it("flags refunds that exceed the payment", () => {
    const o = base({ payments: [{ status: "PARTIALLY_REFUNDED", amount: 1000, updatedAt: now, refunds: [{ status: "PROCESSED", amount: 700, createdAt: now }, { status: "PENDING", amount: 400, createdAt: now }] }] });
    expect(codes(o)).toContain("REFUNDS_EXCEED_PAYMENT");
  });
  it("flags stale pending refunds and failed refunds", () => {
    const old = new Date(now.getTime() - 60 * 3_600_000);
    const o = base({ payments: [{ status: "PARTIALLY_REFUNDED", amount: 1000, updatedAt: now, refunds: [{ status: "PENDING", amount: 100, createdAt: old }, { status: "FAILED", amount: 100, createdAt: now }] }] });
    expect(codes(o)).toEqual(expect.arrayContaining(["REFUND_STALE", "REFUND_FAILED"]));
  });
  it("flags payment status that disagrees with processed refunds", () => {
    const o = base({ payments: [{ status: "REFUNDED", amount: 1000, updatedAt: now, refunds: [{ status: "PROCESSED", amount: 400, createdAt: now }] }] });
    expect(codes(o)).toContain("PAYMENT_STATUS_MISMATCH");
  });
  it("flags shipped order without an active shipment", () => {
    expect(codes(base({ status: "SHIPPED", shipments: [] }))).toContain("SHIPPED_WITHOUT_SHIPMENT");
  });
  it("flags cancelled order with a live shipment", () => {
    expect(codes(base({ status: "CANCELLED", shipments: [{ status: "IN_TRANSIT", lastSyncedAt: now, hasRemittanceLine: false }] }))).toContain("CANCELLED_WITH_LIVE_SHIPMENT");
  });
  it("flags all-delivered shipments on an order that did not move", () => {
    expect(codes(base({ status: "SHIPPED" }))).toContain("DELIVERED_NOT_REFLECTED");
  });
  it("flags stale tracking on live shipments", () => {
    const old = new Date(now.getTime() - 100 * 3_600_000);
    expect(codes(base({ status: "SHIPPED", shipments: [{ status: "IN_TRANSIT", lastSyncedAt: old, hasRemittanceLine: false }] }))).toContain("TRACKING_STALE");
  });
  it("flags COD collected and not remitted after the window", () => {
    const old = new Date(now.getTime() - 8 * 86_400_000);
    const o = base({ payments: [{ status: "COD_COLLECTED", amount: 500, updatedAt: old, refunds: [] }], shipments: [{ status: "DELIVERED", lastSyncedAt: now, hasRemittanceLine: false }] });
    expect(codes(o)).toContain("COD_NOT_REMITTED");
  });
  it("flags accrual marked done with no ledger entry", () => {
    expect(codes(base({ items: [{ supplierAccruedAt: now, accrualCount: 0, reversalCount: 0, returnStatuses: [] }] }))).toContain("ACCRUAL_MISSING");
  });
  it("flags a completed return with no supplier reversal", () => {
    expect(codes(base({ items: [{ supplierAccruedAt: now, accrualCount: 1, reversalCount: 0, returnStatuses: ["COMPLETED"] }] }))).toContain("RETURN_WITHOUT_REVERSAL");
  });
  it("has a label for every code it can emit", () => {
    const emitted = ["NO_PAYMENT_RECORD", "CANCELLED_WITH_MONEY_HELD", "REFUNDS_EXCEED_PAYMENT", "REFUND_FAILED", "REFUND_STALE", "PAYMENT_STATUS_MISMATCH", "COD_NOT_REMITTED", "SHIPPED_WITHOUT_SHIPMENT", "CANCELLED_WITH_LIVE_SHIPMENT", "DELIVERED_NOT_REFLECTED", "ORDER_DELIVERED_SHIPMENT_OPEN", "TRACKING_STALE", "ACCRUAL_MISSING", "RETURN_WITHOUT_REVERSAL"];
    for (const code of emitted) expect(FINDING_LABELS[code]).toBeTruthy();
  });
});

describe("remittance reconciliation", () => {
  const good = { id: "r1", reference: "UTR1", collectedTotal: 1000, deductionTotal: 100, netAmount: 900, lines: [{ collectedAmount: 600, deduction: 60 }, { collectedAmount: 400, deduction: 40 }] };
  it("is clean when lines and net agree", () => {
    expect(reconcileRemittance(good)).toEqual([]);
  });
  it("flags lines that do not add up to the batch", () => {
    expect(reconcileRemittance({ ...good, lines: [{ collectedAmount: 600, deduction: 60 }] }).map((f) => f.code)).toContain("REMITTANCE_COLLECTED_MISMATCH");
  });
  it("flags a wrong net amount", () => {
    expect(reconcileRemittance({ ...good, netAmount: 950 }).map((f) => f.code)).toContain("REMITTANCE_NET_MISMATCH");
  });
});
