import { describe, expect, it } from "vitest";
import { evaluateCoupon, normaliseCouponCode, type CouponRule } from "../src/lib/coupons";

const base: CouponRule = {
  code: "WELCOME10",
  type: "PERCENTAGE",
  valuePaiseOrPercent: 10,
  minOrderPaise: 100000,
  maxDiscountPaise: 50000,
  startsAt: new Date("2026-12-01T00:00:00Z"),
  endsAt: new Date("2026-12-31T23:59:59Z"),
  isActive: true,
  usageLimit: 100,
  usedCount: 0,
  perUserLimit: 1,
};
const ctx = { subtotalPaise: 299900, shippingPaise: 9900, now: new Date("2026-12-13T10:00:00Z"), userRedemptions: 0 };

describe("coupon evaluation", () => {
  it("applies percentage on subtotal", () => {
    const r = evaluateCoupon(base, ctx);
    expect(r.ok && r.discountPaise).toBe(29990);
  });
  it("caps percentage at max discount", () => {
    const r = evaluateCoupon(base, { ...ctx, subtotalPaise: 1000000 });
    expect(r.ok && r.discountPaise).toBe(50000);
  });
  it("applies fixed amount but never more than the subtotal", () => {
    const fixed = { ...base, type: "FIXED" as const, valuePaiseOrPercent: 50000, minOrderPaise: 0, maxDiscountPaise: null };
    expect(evaluateCoupon(fixed, ctx).ok && (evaluateCoupon(fixed, ctx) as { discountPaise: number }).discountPaise).toBe(50000);
    const r = evaluateCoupon(fixed, { ...ctx, subtotalPaise: 30000 });
    expect(r.ok && r.discountPaise).toBe(30000);
  });
  it("free shipping removes shipping only", () => {
    const r = evaluateCoupon({ ...base, type: "FREE_SHIPPING", valuePaiseOrPercent: 0 }, ctx);
    expect(r.ok && r.shippingDiscountPaise).toBe(9900);
    expect(r.ok && r.discountPaise).toBe(0);
    expect(evaluateCoupon({ ...base, type: "FREE_SHIPPING", valuePaiseOrPercent: 0 }, { ...ctx, shippingPaise: 0 }).ok).toBe(false);
  });
  it("enforces dates, activity, limits and minimum order", () => {
    expect(evaluateCoupon(base, { ...ctx, now: new Date("2026-11-30T00:00:00Z") }).ok).toBe(false);
    expect(evaluateCoupon(base, { ...ctx, now: new Date("2027-01-01T00:00:00Z") }).ok).toBe(false);
    expect(evaluateCoupon({ ...base, isActive: false }, ctx).ok).toBe(false);
    expect(evaluateCoupon({ ...base, usedCount: 100 }, ctx).ok).toBe(false);
    expect(evaluateCoupon(base, { ...ctx, userRedemptions: 1 }).ok).toBe(false);
    expect(evaluateCoupon(base, { ...ctx, subtotalPaise: 99999 }).ok).toBe(false);
  });
  it("rejects misconfigured coupons", () => {
    expect(evaluateCoupon({ ...base, valuePaiseOrPercent: 150 }, ctx).ok).toBe(false);
    expect(evaluateCoupon({ ...base, type: "FIXED", valuePaiseOrPercent: 0 }, ctx).ok).toBe(false);
  });
  it("normalises codes", () => {
    expect(normaliseCouponCode("  welcome 10 ")).toBe("WELCOME10");
  });
});
