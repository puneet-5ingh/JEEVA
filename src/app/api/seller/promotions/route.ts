import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";
import { isSameOriginRequest } from "@/lib/request-origin";
import { codeInUse, MAX_OFFER_PERCENT, offerCodeSchema, offerFitsPrice, offerWithinCost } from "@/lib/seller-offers";

export const dynamic = "force-dynamic";

const createSchema = z
  .object({
    title: z.string().trim().min(3).max(80),
    type: z.enum(["PERCENT_OFF", "FLAT_OFF", "FREE_SHIPPING"]),
    value: z.number().min(0).max(1000000).default(0),
    code: offerCodeSchema,
    minOrderAmount: z.number().min(0).max(1000000).optional(),
    startsAt: z.string().datetime().optional().or(z.literal("")),
    endsAt: z.string().datetime().optional().or(z.literal("")),
    productIds: z.array(z.string().min(1)).min(1).max(200),
  })
  .superRefine((v, ctx) => {
    if (v.type === "PERCENT_OFF" && (v.value < 1 || v.value > MAX_OFFER_PERCENT)) ctx.addIssue({ code: "custom", path: ["value"], message: `Percent must be between 1 and ${MAX_OFFER_PERCENT}.` });
    if (v.type === "FLAT_OFF" && v.value < 1) ctx.addIssue({ code: "custom", path: ["value"], message: "Flat amount must be at least ₹1." });
    if (v.endsAt && new Date(v.endsAt).getTime() <= Date.now()) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End date must be in the future." });
    if (v.startsAt && v.endsAt && new Date(v.endsAt) <= new Date(v.startsAt)) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "End date must be after start date." });
  });

// Sellers create offers only for their own products: automatic, or with a coupon code buyers enter at
// checkout. New offers wait for owner approval; the seller funds the discount (deducted from the payable).
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const auth = await requireActiveSeller();
  if ("error" in auth) return auth.error;
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request" }, { status: 400 });
  const v = parsed.data;
  const productIds = [...new Set(v.productIds)];

  const owned = await db.product.findMany({
    where: { id: { in: productIds }, sellerId: auth.seller.id, deletedAt: null },
    select: { title: true, price: true, sellerCostPrice: true, variants: { where: { isActive: true }, select: { price: true } } },
  });
  if (owned.length !== productIds.length) return NextResponse.json({ error: "One or more products are not in your catalogue." }, { status: 400 });
  for (const product of owned) {
    const prices = [Number(product.price), ...product.variants.map((variant) => (variant.price === null ? Number(product.price) : Number(variant.price)))];
    const problem = offerFitsPrice(v, Math.min(...prices)) ?? (product.sellerCostPrice === null ? null : offerWithinCost(v, Math.max(...prices), Number(product.sellerCostPrice)));
    if (problem) return NextResponse.json({ error: `${product.title}: ${problem}` }, { status: 400 });
  }
  const code = v.code ?? null;
  if (code && (await codeInUse(code))) return NextResponse.json({ error: "This coupon code is already in use. Choose another code." }, { status: 409 });

  const promotion = await db.promotion.create({
    data: {
      sellerId: auth.seller.id,
      title: v.title,
      code,
      type: v.type,
      value: v.type === "FREE_SHIPPING" ? 0 : v.value,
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
