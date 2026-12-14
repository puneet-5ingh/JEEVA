import type { Prisma } from "@prisma/client";
import { toPaise } from "@/lib/money";
import { evaluateCoupon, normaliseCouponCode, type CouponResult } from "@/lib/coupons";

type Client = Pick<Prisma.TransactionClient, "coupon" | "couponRedemption" | "order">;

/**
 * Load a coupon by code and evaluate it for this cart on the server.
 * Per-customer use counts redemptions by signed-in user OR by email (guests).
 */
export async function resolveCoupon(
  client: Client,
  input: { code: string; subtotalPaise: number; shippingPaise: number; userId: string | null; email: string | null; now?: Date },
): Promise<(CouponResult & { couponId?: string; code: string })> {
  const code = normaliseCouponCode(input.code);
  if (!/^[A-Z0-9_-]{3,32}$/.test(code)) return { ok: false, reason: "Enter a valid coupon code.", code };
  const coupon = await client.coupon.findUnique({ where: { code } });
  if (!coupon || coupon.isDemo) return { ok: false, reason: "This coupon code is not valid.", code };

  let userRedemptions = 0;
  if (input.userId || input.email) {
    const orders = await client.order.findMany({
      where: {
        couponId: coupon.id,
        status: { not: "CANCELLED" },
        OR: [...(input.userId ? [{ userId: input.userId }] : []), ...(input.email ? [{ email: input.email.toLowerCase() }] : [])],
      },
      select: { id: true },
    });
    userRedemptions = orders.length;
  }

  const result = evaluateCoupon(
    {
      code,
      type: coupon.type,
      valuePaiseOrPercent: coupon.type === "PERCENTAGE" ? Number(coupon.value) : toPaise(coupon.value),
      minOrderPaise: toPaise(coupon.minOrder),
      maxDiscountPaise: coupon.maxDiscount === null ? null : toPaise(coupon.maxDiscount),
      startsAt: coupon.startsAt,
      endsAt: coupon.endsAt,
      isActive: coupon.isActive,
      usageLimit: coupon.usageLimit,
      usedCount: coupon.usedCount,
      perUserLimit: coupon.perUserLimit,
    },
    { subtotalPaise: input.subtotalPaise, shippingPaise: input.shippingPaise, now: input.now ?? new Date(), userRedemptions },
  );
  return { ...result, couponId: coupon.id, code };
}

/**
 * Atomically consume one use inside the order transaction. Fails if the
 * global limit was reached concurrently.
 */
export async function claimCouponUse(tx: Prisma.TransactionClient, couponId: string, usageLimit: number | null): Promise<boolean> {
  const updated = await tx.coupon.updateMany({
    where: { id: couponId, isActive: true, ...(usageLimit !== null ? { usedCount: { lt: usageLimit } } : {}) },
    data: { usedCount: { increment: 1 } },
  });
  return updated.count === 1;
}

/**
 * Give a coupon use back when its order is cancelled. Idempotent: the
 * redemption row is deleted first, so a second call does nothing.
 */
export async function releaseCouponUse(tx: Prisma.TransactionClient, orderId: string): Promise<boolean> {
  const redemption = await tx.couponRedemption.findUnique({ where: { orderId }, select: { id: true, couponId: true } });
  if (!redemption) return false;
  const removed = await tx.couponRedemption.deleteMany({ where: { id: redemption.id } });
  if (removed.count !== 1) return false;
  await tx.coupon.updateMany({ where: { id: redemption.couponId, usedCount: { gt: 0 } }, data: { usedCount: { decrement: 1 } } });
  return true;
}
