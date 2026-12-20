import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseSettlementCsv, reconcileSettlement, splitCsvLine, type LedgerPayment } from "@/lib/settlements/razorpay";

const period = { from: new Date("2026-12-01T00:00:00Z"), to: new Date("2026-12-31T23:59:59Z") };
const sample = readFileSync(fileURLToPath(new URL("./fixtures/razorpay-settlement-sample.csv", import.meta.url)), "utf8");
const ledger: LedgerPayment[] = [
  { providerPaymentId: "pay_SAMPLE0001", orderId: "a", orderNumber: "JV-1001", amount: 1000, status: "CAPTURED", refundedAmount: 0, capturedAt: new Date("2026-12-05T00:00:00Z") },
  { providerPaymentId: "pay_SAMPLE0002", orderId: "b", orderNumber: "JV-1002", amount: 2500, status: "CAPTURED", refundedAmount: 0, capturedAt: new Date("2026-12-06T00:00:00Z") },
  { providerPaymentId: "pay_SAMPLE0003", orderId: "c", orderNumber: "JV-1003", amount: 800, status: "PARTIALLY_REFUNDED", refundedAmount: 200, capturedAt: new Date("2026-12-07T00:00:00Z") },
];

describe("settlement CSV parsing", () => {
  it("splits quoted fields with commas", () => {
    expect(splitCsvLine('pay_1,"Shop, Delhi",100')).toEqual(["pay_1", "Shop, Delhi", "100"]);
  });
  it("reads the sample file", () => {
    const { rows, errors } = parseSettlementCsv(sample);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(4);
    expect(rows[2]!.refundAmount).toBe(200);
  });
  it("refuses a file without a payment id or amount column", () => {
    expect(parseSettlementCsv("foo,bar\n1,2").errors[0]).toMatch(/Required columns/);
  });
  it("reports a row with an unreadable number", () => {
    const { errors } = parseSettlementCsv("payment_id,amount\npay_X1,abc");
    expect(errors[0]).toMatch(/could not be read/);
  });
});

describe("settlement reconciliation", () => {
  it("matches clean rows and flags the rest", () => {
    const { rows } = parseSettlementCsv(sample);
    const { findings, summary } = reconcileSettlement(rows, ledger, period);
    const codes = findings.map((f) => f.code);
    expect(summary.matched).toBe(3);
    expect(codes).toContain("PAYMENT_NOT_IN_LEDGER");
    expect(codes).not.toContain("AMOUNT_MISMATCH");
    expect(codes).not.toContain("NET_ARITHMETIC_MISMATCH");
    expect(codes).not.toContain("REFUND_NOT_IN_LEDGER");
  });
  it("flags an amount that disagrees with the shop record", () => {
    const { rows } = parseSettlementCsv(sample.replace("1000.00,20.00,3.60,976.40", "1100.00,20.00,3.60,976.40"));
    expect(reconcileSettlement(rows, ledger, period).findings.map((f) => f.code)).toContain("AMOUNT_MISMATCH");
  });
  it("flags a settled amount that does not match amount minus fee and tax", () => {
    const { rows } = parseSettlementCsv(sample.replace("976.40", "970.00"));
    expect(reconcileSettlement(rows, ledger, period).findings.map((f) => f.code)).toContain("NET_ARITHMETIC_MISMATCH");
  });
  it("flags a captured payment missing from the file", () => {
    const { rows } = parseSettlementCsv(sample.split("\n").filter((l) => !l.startsWith("pay_SAMPLE0002")).join("\n"));
    expect(reconcileSettlement(rows, ledger, period).findings.map((f) => f.code)).toContain("NOT_IN_SETTLEMENT");
  });
  it("flags a refund in the file that the shop has not processed", () => {
    const { rows } = parseSettlementCsv(sample);
    const short = ledger.map((p) => (p.providerPaymentId === "pay_SAMPLE0003" ? { ...p, refundedAmount: 0 } : p));
    expect(reconcileSettlement(rows, short, period).findings.map((f) => f.code)).toContain("REFUND_NOT_IN_LEDGER");
  });
  it("flags a duplicate payment row", () => {
    const { rows } = parseSettlementCsv(sample + "\npay_SAMPLE0001,JV-1001,1000.00,20.00,3.60,976.40,0");
    expect(reconcileSettlement(rows, ledger, period).findings.map((f) => f.code)).toContain("DUPLICATE_ROW");
  });
});
