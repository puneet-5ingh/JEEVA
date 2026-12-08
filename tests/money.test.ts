import { describe, expect, it } from "vitest";
import { toPaise, round2, D, taxFromInclusive } from "@/lib/money";

describe("money", () => {
  it("converts to integer paise without float drift", () => {
    expect(toPaise("199.99")).toBe(19999);
    expect(toPaise("0.1") + toPaise("0.2")).toBe(30);
  });
  it("rounds half up", () => {
    expect(round2(D("10.005")).toString()).toBe("10.01");
  });
  it("extracts tax from an inclusive price", () => {
    expect(taxFromInclusive("118", "18").toString()).toBe("18");
  });
});
