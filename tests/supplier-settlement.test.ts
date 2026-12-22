import { describe, expect, it } from "vitest";
import {
  allocateShipping,
  commissionPaise,
  isPastReturnWindow,
  proportionalReversal,
  settleLine,
} from "../src/lib/finance/supplier-settlement";

const line = {
  quantity: 2,
  unitPricePaise: 200000, // ₹2,000 selling price
  costPaise: 120000, // ₹1,200 supplier cost
  commissionType: "PERCENTAGE" as const,
  commissionValue: 10,
  shippingSharePaise: 9900,
};

describe("commission (owner policy: % of selling price)", () => {
  it("charges percentage on selling price × qty", () => {
    expect(commissionPaise(line)).toBe(40000); // 10% of ₹4,000
  });
  it("supports fractional percentages without float drift", () => {
    expect(commissionPaise({ ...line, quantity: 1, unitPricePaise: 99999, commissionValue: 12.5 })).toBe(12500);
  });
  it("charges fixed commission per unit", () => {
    expect(commissionPaise({ ...line, commissionType: "FIXED", commissionValue: 150 })).toBe(30000);
  });
  it("rejects invalid commission", () => {
    expect(() => commissionPaise({ ...line, commissionValue: 101 })).toThrow();
    expect(() => commissionPaise({ ...line, commissionValue: -1 })).toThrow();
  });
});

describe("settlement modes", () => {
  it("FULL_ACTUAL_COST pays cost × qty with no deductions", () => {
    const r = settleLine("FULL_ACTUAL_COST", line);
    expect(r.payablePaise).toBe(240000);
    expect(r.commissionPaise).toBe(0);
    expect(r.shippingDeductionPaise).toBe(0);
  });
  it("DEDUCT mode subtracts commission and customer-paid shipping", () => {
    const r = settleLine("DEDUCT_SHIPPING_AND_COMMISSION", line);
    expect(r.payablePaise).toBe(240000 - 40000 - 9900);
    expect(r.excessDeductionPaise).toBe(0);
  });
  it("never goes negative; carries the excess separately", () => {
    const r = settleLine("DEDUCT_SHIPPING_AND_COMMISSION", { ...line, costPaise: 10000, quantity: 1 });
    expect(r.payablePaise).toBe(0);
    expect(r.excessDeductionPaise).toBe(20000 + 9900 - 10000);
  });
  it("deducts seller-funded offers in both modes", () => {
    const full = settleLine("FULL_ACTUAL_COST", { ...line, sellerFundedPaise: 15000 });
    expect(full.payablePaise).toBe(240000 - 15000);
    expect(full.sellerFundedPaise).toBe(15000);
    const deduct = settleLine("DEDUCT_SHIPPING_AND_COMMISSION", { ...line, sellerFundedPaise: 15000 });
    expect(deduct.payablePaise).toBe(240000 - 40000 - 9900 - 15000);
  });
  it("carries an offer larger than the payable as excess", () => {
    const r = settleLine("FULL_ACTUAL_COST", { ...line, quantity: 1, costPaise: 10000, sellerFundedPaise: 12000 });
    expect(r.payablePaise).toBe(0);
    expect(r.excessDeductionPaise).toBe(2000);
  });
});

describe("shipping allocation", () => {
  it("splits exactly to the paisa by line value", () => {
    const shares = allocateShipping([100000, 33333, 66667], 9999);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(9999);
    expect(shares[0]).toBe(5000);
  });
  it("handles zero-value lines and empty input", () => {
    expect(allocateShipping([0, 0, 0], 100).reduce((a, b) => a + b, 0)).toBe(100);
    expect(allocateShipping([], 100)).toEqual([]);
  });
});

describe("timing and reversals", () => {
  it("accrues only after the full return window", () => {
    const delivered = new Date("2026-12-01T10:00:00Z");
    expect(isPastReturnWindow(delivered, 7, new Date("2026-12-08T09:59:59Z"))).toBe(false);
    expect(isPastReturnWindow(delivered, 7, new Date("2026-12-08T10:00:00Z"))).toBe(true);
  });
  it("reverses proportionally for partial returns", () => {
    expect(proportionalReversal(190100, 2, 1)).toBe(95050);
    expect(proportionalReversal(190100, 2, 2)).toBe(190100);
    expect(() => proportionalReversal(100, 2, 3)).toThrow();
  });
});
