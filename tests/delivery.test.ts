import { describe, expect, it } from "vitest";
import { addBusinessDays, estimateDelivery } from "@/lib/delivery";
import { pincode, indianMobile } from "@/lib/validation";
import { discountPercent, publicProductWhere } from "@/lib/catalog";

describe("delivery estimate", () => {
  it("skips Sundays", () => {
    // Saturday 2026-01-03 + 1 business day = Monday 2026-01-05
    expect(addBusinessDays(new Date(2026, 0, 3), 1).getDay()).toBe(1);
  });
  it("returns an ordered window", () => {
    const { earliest, latest } = estimateDelivery(new Date(2026, 0, 5), 3, 6);
    expect(latest.getTime()).toBeGreaterThan(earliest.getTime());
  });
});

describe("Indian input validation", () => {
  it("accepts valid and rejects invalid PIN codes", () => {
    expect(pincode.safeParse("302001").success).toBe(true);
    expect(pincode.safeParse("012345").success).toBe(false);
    expect(pincode.safeParse("30200").success).toBe(false);
  });
  it("validates mobile numbers", () => {
    expect(indianMobile.safeParse("9876543210").success).toBe(true);
    expect(indianMobile.safeParse("1234567890").success).toBe(false);
  });
});

describe("catalog", () => {
  it("derives discount percent", () => {
    expect(discountPercent(800, 1000)).toBe(20);
    expect(discountPercent(1000, 800)).toBe(0);
  });
  it("only exposes ACTIVE, non-deleted products", () => {
    expect(publicProductWhere.status).toBe("ACTIVE");
    expect(publicProductWhere.deletedAt).toBeNull();
  });
});
