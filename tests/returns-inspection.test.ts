import { describe, expect, it } from "vitest";
import { validateInspection } from "@/lib/returns/inspection";

const base = { quantity: 2, restockQty: 2, damagedQty: 0, condition: "GOOD" as const, note: null };

describe("return inspection rules", () => {
  it("accepts a clean full restock", () => {
    expect(validateInspection(base)).toBeNull();
  });
  it("accepts a split with a note", () => {
    expect(validateInspection({ ...base, restockQty: 1, damagedQty: 1, condition: "MIXED", note: "one unit has a cracked lid" })).toBeNull();
  });
  it("requires every unit to be accounted for", () => {
    expect(validateInspection({ ...base, restockQty: 1, damagedQty: 0 })).toBe("QTY_MISMATCH");
  });
  it("rejects negative or fractional quantities", () => {
    expect(validateInspection({ ...base, restockQty: -1, damagedQty: 3 })).toBe("INVALID_QUANTITY");
    expect(validateInspection({ ...base, restockQty: 1.5, damagedQty: 0.5 })).toBe("INVALID_QUANTITY");
  });
  it("blocks Good condition when units are damaged", () => {
    expect(validateInspection({ ...base, restockQty: 1, damagedQty: 1, condition: "GOOD", note: "x" })).toBe("CONDITION_MISMATCH");
  });
  it("requires damaged condition to carry damaged units", () => {
    expect(validateInspection({ ...base, condition: "DAMAGED", note: "x" })).toBe("CONDITION_MISMATCH");
  });
  it("requires a note for damage or non-good condition", () => {
    expect(validateInspection({ ...base, restockQty: 1, damagedQty: 1, condition: "DAMAGED", note: "  " })).toBe("NOTE_REQUIRED");
    expect(validateInspection({ ...base, condition: "USED", note: null })).toBe("NOTE_REQUIRED");
  });
  it("rejects zero-unit inspections", () => {
    expect(validateInspection({ ...base, quantity: 0, restockQty: 0, damagedQty: 0 })).toBe("INVALID_QUANTITY");
  });
});
