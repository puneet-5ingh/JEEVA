/**
 * Pure coupon evaluation (integer paise). Unit-tested in tests/coupons.test.ts.
 * The server always recomputes; the browser's numbers are never trusted.
 */

export type CouponRule = {
  code: string;
  type: "PERCENTAGE" | "FIXED" | "FREE_SHIPPING";
  /** Percent for PERCENTAGE (e.g. 10), rupees for FIXED (as paise here). */
  valuePaiseOrPercent: number;
  minOrderPaise: number;
  maxDiscountPaise: number | null;
  startsAt: Date;
  endsAt: Date;
  isActive: boolean;
  usageLimit: number | null;
  usedCount: number;
  perUserLimit: number;
};

export type CouponContext = {
  subtotalPaise: number;
  shippingPaise: number;
  now: Date;
  /** Redemptions by this customer/email so far. */
  userRedemptions: number;
};

export type CouponResult =
  | { ok: true; discountPaise: number; shippingDiscountPaise: number; label: string }
  | { ok: false; reason: string };

export function normaliseCouponCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}

export function evaluateCoupon(rule: CouponRule, ctx: CouponContext): CouponResult {
  if (!rule.isActive) return { ok: false, reason: "This coupon is not active." };
  if (ctx.now < rule.startsAt) return { ok: false, reason: "This coupon is not active yet." };
  if (ctx.now > rule.endsAt) return { ok: false, reason: "This coupon has expired." };
  if (rule.usageLimit !== null && rule.usedCount >= rule.usageLimit) return { ok: false, reason: "This coupon has reached its usage limit." };
  if (ctx.userRedemptions >= Math.max(1, rule.perUserLimit)) return { ok: false, reason: "You have already used this coupon." };
  if (ctx.subtotalPaise < rule.minOrderPaise) {
    return { ok: false, reason: `Add ₹${((rule.minOrderPaise - ctx.subtotalPaise) / 100).toFixed(2)} more to use this coupon.` };
  }

  if (rule.type === "FREE_SHIPPING") {
    if (ctx.shippingPaise <= 0) return { ok: false, reason: "Shipping is already free on this order." };
    return { ok: true, discountPaise: 0, shippingDiscountPaise: ctx.shippingPaise, label: "Free shipping" };
  }

  let discount: number;
  if (rule.type === "PERCENTAGE") {
    if (rule.valuePaiseOrPercent <= 0 || rule.valuePaiseOrPercent > 100) return { ok: false, reason: "This coupon is misconfigured." };
    const bps = Math.round(rule.valuePaiseOrPercent * 100);
    discount = Math.floor((ctx.subtotalPaise * bps) / 10000);
  } else {
    if (rule.valuePaiseOrPercent <= 0) return { ok: false, reason: "This coupon is misconfigured." };
    discount = Math.round(rule.valuePaiseOrPercent);
  }
  if (rule.maxDiscountPaise !== null) discount = Math.min(discount, rule.maxDiscountPaise);
  // Never discount below zero merchandise value.
  discount = Math.max(0, Math.min(discount, ctx.subtotalPaise));
  if (discount === 0) return { ok: false, reason: "This coupon gives no discount on this order." };
  const label = rule.type === "PERCENTAGE" ? `${rule.valuePaiseOrPercent}% off` : `₹${(discount / 100).toFixed(0)} off`;
  return { ok: true, discountPaise: discount, shippingDiscountPaise: 0, label };
}
