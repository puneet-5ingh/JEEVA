import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";
import { isSameOriginRequest } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

const createSchema = z
  .object({
    title: z.string().trim().min(3).max(80),
    type: z.enum(["PERCENT_OFF", "FLAT_OFF", "FREE_SHIPPING"]),
    value: z.number().min(0).max(1000000).default(0),
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/).optional().or(z.literal("")),
    minOrderAmount: z.number().min(0).max(1000000).optional(),
    startsAt: z.string().datetime().optional().or(z.literal("")),
    endsAt: z.string().datetime().optional().or(z.literal("")),
    productIds: z.array(z.string().min(1)).min(1).max(200),
  })
  .superRefine((v, ctx) => {
    if (v.type === "PERCENT_OFF" && (v.value <= 0 || v.value > 100)) ctx.addIssue({ code: "custom", path: ["value"], message: "Percent must be between 1 and 100." });
    if (v.type === "FLAT_OFF" && v.value <= 0) ctx.addIssue({ code: "custom", path: ["value"], message: "Flat amount must be greater than 0." });
    if (v.startsAt && v.endsAt && new Date(v.endsAt) <= new Date(v.startsAt)) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End date must be after start date." });
  });

// Sellers create promotions only for their own products. New promotions wait for owner approval.
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const auth = await requireActiveSeller();
  if ("error" in auth) return auth.error;
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const v = parsed.data;
  const productIds = [...new Set(v.productIds)];

  const owned = await db.product.count({ where: { id: { in: productIds }, sellerId: auth.seller.id } });
  if (owned !== productIds.length) return NextResponse.json({ error: "One or more products are not in your catalogue." }, { status: 400 });

  const code = v.code ? v.code : null;
  if (code && (await db.promotion.findUnique({ where: { code }, select: { id: true } }))) {
    return NextResponse.json({ error: "This coupon code is already in use." }, { status: 409 });
  }

  const promotion = await db.promotion.create({
    data: {
      sellerId: auth.seller.id,
      title: v.title,
      code,
      type: v.type,
      value: v.value,
      minOrderAmount: v.minOrderAmount ?? null,
      startsAt: v.startsAt ? new Date(v.startsAt) : null,
      endsAt: v.endsAt ? new Date(v.endsAt) : null,
      status: "PENDING_APPROVAL",
      products: { create: productIds.map((productId) => ({ productId })) },
    },
    select: { id: true, status: true },
  });
  return NextResponse.json({ ok: true, promotion }, { status: 201 });
}
