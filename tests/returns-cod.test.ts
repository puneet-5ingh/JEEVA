import { describe, expect, it } from "vitest";
import { checkRemittance, rupeesToPaise } from "../src/lib/finance/cod-remittance";
import { nextReturnPickupState, returnChannelOrderId } from "../src/lib/fulfilment/return-pickup";

describe("COD remittance check", () => {
  const lines = [
    { shipmentId: "a", expectedPaise: 129900, collectedPaise: 129900, deductionPaise: 4500 },
    { shipmentId: "b", expectedPaise: 50000, collectedPaise: 50000, deductionPaise: 2000 },
  ];
  it("accepts when collected minus deductions equals the bank credit exactly", () => {
    const result = checkRemittance(lines, 129900 + 50000 - 6500);
    expect(result.ok).toBe(true);
  });
  it("rejects any mismatch with the bank credit", () => {
    expect(checkRemittance(lines, 173400 + 1).ok).toBe(false);
  });
  it("rejects over-collection, duplicate parcels and oversized deductions", () => {
    expect(checkRemittance([{ shipmentId: "a", expectedPaise: 100, collectedPaise: 101, deductionPaise: 0 }], 101).ok).toBe(false);
    expect(checkRemittance([lines[0]!, lines[0]!], 0).ok).toBe(false);
    expect(checkRemittance([{ shipmentId: "a", expectedPaise: 100, collectedPaise: 100, deductionPaise: 101 }], 0).ok).toBe(false);
    expect(checkRemittance([], 0).ok).toBe(false);
  });
  it("reports shortfalls without rejecting them", () => {
    const result = checkRemittance([{ shipmentId: "a", expectedPaise: 1000, collectedPaise: 800, deductionPaise: 0 }], 800);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.shortfallPaise).toBe(200);
  });
  it("parses rupee strings to paise", () => {
    expect(rupeesToPaise("1,299.5")).toBe(129950);
    expect(rupeesToPaise("₹ 10")).toBe(1000);
    expect(rupeesToPaise("10.555")).toBeNull();
    expect(rupeesToPaise("-5")).toBeNull();
  });
});

describe("reverse pickup states", () => {
  it("moves forward on courier evidence only", () => {
    expect(nextReturnPickupState("AWB_ASSIGNED", "PICKED UP")).toBe("PICKED_UP");
    expect(nextReturnPickupState("PICKED_UP", "IN TRANSIT")).toBe("IN_TRANSIT");
    expect(nextReturnPickupState("IN_TRANSIT", "DELIVERED")).toBe("DELIVERED");
    expect(nextReturnPickupState("IN_TRANSIT", "PICKED UP")).toBeNull();
    expect(nextReturnPickupState("AWB_ASSIGNED", "OUT FOR PICKUP")).toBeNull();
    // RTO on a reverse pickup means the item went back to the customer, not received.
    expect(nextReturnPickupState("IN_TRANSIT", "RTO DELIVERED")).toBeNull();
  });
  it("never changes a finished pickup and only cancels before collection", () => {
    expect(nextReturnPickupState("DELIVERED", "IN TRANSIT")).toBeNull();
    expect(nextReturnPickupState("AWB_ASSIGNED", "CANCELED")).toBe("CANCELLED");
    expect(nextReturnPickupState("IN_TRANSIT", "CANCELED")).toBeNull();
  });
  it("builds safe return channel ids", () => {
    expect(returnChannelOrderId("JV-1-AB", "cretabcdef", 2)).toBe("RET-JV-1-AB-abcdef-2");
  });
});
