import { describe, expect, it } from "vitest";
import { availableQuantity, stockStatus, type StockLevels } from "@/lib/inventory/availability";

const base: StockLevels = { onHand: 10, reserved: 0, damaged: 0, incoming: 0, reorderLevel: 5, safetyStock: 2 };

describe("availableQuantity", () => {
  it("subtracts reserved and damaged stock from on-hand", () => {
    expect(availableQuantity({ ...base, reserved: 3, damaged: 2 })).toBe(5);
  });

  it("never counts incoming stock as available", () => {
    expect(availableQuantity({ ...base, onHand: 0, incoming: 50 })).toBe(0);
  });

  it("rejects negative or fractional quantities", () => {
    expect(() => availableQuantity({ ...base, onHand: -1 })).toThrow("INVALID_STOCK_QUANTITY:onHand");
    expect(() => availableQuantity({ ...base, reserved: 1.5 })).toThrow("INVALID_STOCK_QUANTITY:reserved");
  });
});

describe("stockStatus", () => {
  it("is IN_STOCK above the reorder level", () => {
    expect(stockStatus(base)).toBe("IN_STOCK");
  });

  it("is LOW at or below the reorder level", () => {
    expect(stockStatus({ ...base, onHand: 5 })).toBe("LOW");
  });

  it("is CRITICAL at or below safety stock", () => {
    expect(stockStatus({ ...base, onHand: 2 })).toBe("CRITICAL");
  });

  it("uses available quantity, so reservations push a product into CRITICAL", () => {
    expect(stockStatus({ ...base, onHand: 10, reserved: 8 })).toBe("CRITICAL");
  });

  it("reports INCOMING when nothing is sellable but a delivery is due", () => {
    expect(stockStatus({ ...base, onHand: 0, incoming: 20 })).toBe("INCOMING");
  });

  it("reports DAMAGED when nothing is sellable and damaged stock exists", () => {
    expect(stockStatus({ ...base, onHand: 3, damaged: 3 })).toBe("DAMAGED");
  });

  it("reports OUT_OF_STOCK when nothing is sellable", () => {
    expect(stockStatus({ ...base, onHand: 0 })).toBe("OUT_OF_STOCK");
  });

  it("reports DISCONTINUED regardless of quantities", () => {
    expect(stockStatus(base, { discontinued: true })).toBe("DISCONTINUED");
  });
});
