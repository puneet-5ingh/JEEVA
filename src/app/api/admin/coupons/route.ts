import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { normaliseCouponCode } from "@/lib/coupons";
import { rupeesToPaise } from "@/lib/finance/cod-remittance";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const money = z.union([z.string(), z.number()]).transform((value, ctx) => {
  const paise = rupeesToPaise(value);
  if (paise === null) { ctx.addIssue({ code: "custom", message: "Enter rupees with at most 2 decimals." }); return z.NEVER; }
  return paise;
});
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    code: z.string().transform(normaliseCouponCode).pipe(z.string().regex(/^[A-Z0-9_-]{3,32}$/, "Code: 3–32 letters, numbers, - or _.")),
    type: z.enum(["PERCENTAGE", "FIXED", "FREE_SHIPPING"]),
    value: z.union([z.string(), z.number()]).optional(),
    minOrder: money.optional(),
    maxDiscount: money.optional(),
    startsOn: date,
    endsOn: date,
    usageLimit: z.number().int().min(1).max(1_000_000).optional(),
    perUserLimit: z.number().int().min(1).max(100).default(1),
  }),
  z.object({ action: z.literal("toggle"), couponId: z.string().min(1).max(100), active: z.boolean() }),
]);

/** Owner-only coupon management. Coupons are never deleted (order history references them). */
export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid coupon." }, { status: 400 });
  const input = parsed.data;

  try {
    if (input.action === "toggle") {
      const coupon = await db.coupon.update({ where: { id: input.couponId }, data: { isActive: input.active } });
      await db.auditLog.create({ data: { actorId: owner.id, action: input.active ? "COUPON_ACTIVATED" : "COUPON_DEACTIVATED", entity: "Coupon", entityId: coupon.id } });
      return NextResponse.json({ ok: true, message: input.active ? "Coupon activated." : "Coupon deactivated." });
    }

    let value = new Prisma.Decimal(0);
    if (input.type === "PERCENTAGE") {
      const text = String(input.value ?? "").trim();
      const pct = Number(text);
      if (!/^\d+(\.\d{1,2})?$/.test(text) || pct < 0.01 || pct > 90) {
        return NextResponse.json({ error: "Percentage must be between 0.01 and 90." }, { status: 400 });
      }
      value = new Prisma.Decimal(pct);
    } else if (input.type === "FIXED") {
      const paise = input.value === undefined ? null : rupeesToPaise(input.value);
      if (!paise) return NextResponse.json({ error: "Enter the fixed discount in rupees." }, { status: 400 });
      value = new Prisma.Decimal(paise).div(100);
    }
    const realDate = (value: string) => {
      const [y, m, d] = value.split("-").map(Number);
      const probe = new Date(Date.UTC(y!, m! - 1, d!));
      return probe.getUTCFullYear() === y && probe.getUTCMonth() === m! - 1 && probe.getUTCDate() === d;
    };
    if (!realDate(input.startsOn) || !realDate(input.endsOn)) {
      return NextResponse.json({ error: "Enter real calendar dates." }, { status: 400 });
    }
    if (input.maxDiscount === 0) {
      return NextResponse.json({ error: "Max discount must be greater than ₹0 (leave it empty for no cap)." }, { status: 400 });
    }
    const startsAt = new Date(input.startsOn + "T00:00:00+05:30");
    const endsAt = new Date(input.endsOn + "T23:59:59+05:30");
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      return NextResponse.json({ error: "End date must be after the start date." }, { status: 400 });
    }
    // Buyers type store coupons and seller offer codes into the same box, so codes must not clash.
    if (await db.promotion.findUnique({ where: { code: input.code }, select: { id: true } })) {
      return NextResponse.json({ error: "A seller offer already uses this code. Choose another code." }, { status: 409 });
    }
    const coupon = await db.coupon.create({
      data: {
        code: input.code,
        type: input.type,
        value,
        minOrder: new Prisma.Decimal(input.minOrder ?? 0).div(100),
        maxDiscount: input.maxDiscount ? new Prisma.Decimal(input.maxDiscount).div(100) : null,
        startsAt,
        endsAt,
        usageLimit: input.usageLimit ?? null,
        perUserLimit: input.perUserLimit,
        isActive: true,
      },
    });
    await db.auditLog.create({ data: { actorId: owner.id, action: "COUPON_CREATED", entity: "Coupon", entityId: coupon.id, after: { code: coupon.code, type: coupon.type, value: coupon.value.toString() } } });
    return NextResponse.json({ ok: true, message: `Coupon ${coupon.code} created.` });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return NextResponse.json({ error: "A coupon with this code already exists." }, { status: 409 });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") return NextResponse.json({ error: "Coupon not found." }, { status: 404 });
    console.error("Coupon action failed:", error);
    return NextResponse.json({ error: "Coupon action failed." }, { status: 500 });
  }
}
