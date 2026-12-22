import { z } from "zod";
import { db } from "@/lib/db";

/**
 * Seller offers chosen while adding or editing a product: % off, ₹ off or free delivery.
 * An offer is a Promotion limited to that one product. It waits for owner approval, then applies at
 * checkout (see src/lib/pricing.ts): automatically, or only when the buyer enters its coupon code. The seller funds it:
 * the discount and any waived delivery are deducted from the seller's payable.
 */

export const OFFER_TYPES = ["PERCENT_OFF", "FLAT_OFF", "FREE_SHIPPING"] as const;
export type OfferType = (typeof OFFER_TYPES)[number];
export const MAX_OFFER_PERCENT = 90;

const optionalDate = z.string().trim().max(40).optional().or(z.literal("")).transform((value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
});

/** Optional coupon code: 3 to 20 letters or digits, stored in capitals. Blank means automatic. */
export const offerCodeSchema = z
  .string()
  .trim()
  .max(20)
  .optional()
  .nullable()
  .transform((value) => (value ? value.toUpperCase() : null))
  .refine((value) => value === null || /^[A-Z0-9]{3,20}$/.test(value), "Coupon code must be 3 to 20 letters or numbers.");

export const offerInputSchema = z
  .object({
    type: z.enum(OFFER_TYPES),
    code: offerCodeSchema,
    value: z.coerce.number().min(0).max(1_000_000).default(0),
    minOrderAmount: z.coerce.number().min(0).max(1_000_000).optional().nullable(),
    startsAt: optionalDate,
    endsAt: optionalDate,
  })
  .superRefine((v, ctx) => {
    if (v.startsAt === undefined) ctx.addIssue({ code: "custom", path: ["startsAt"], message: "Offer start date is not valid." });
    if (v.endsAt === undefined) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Offer end date is not valid." });
    if (v.type === "PERCENT_OFF" && (v.value < 1 || v.value > MAX_OFFER_PERCENT)) ctx.addIssue({ code: "custom", path: ["value"], message: `Offer percent must be between 1 and ${MAX_OFFER_PERCENT}.` });
    if (v.type === "FLAT_OFF" && v.value < 1) ctx.addIssue({ code: "custom", path: ["value"], message: "Offer amount must be at least ₹1." });
    if (v.endsAt && v.endsAt.getTime() <= Date.now()) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Offer end date must be in the future." });
    if (v.startsAt && v.endsAt && v.endsAt <= v.startsAt) ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Offer end date must be after the start date." });
  });
export type OfferInput = z.infer<typeof offerInputSchema>;

export function offerTitle(type: OfferType, value: number): string {
  if (type === "PERCENT_OFF") return `${Number(value.toFixed(2))}% off`;
  if (type === "FLAT_OFF") return `₹${Number(value.toFixed(2)).toLocaleString("en-IN")} off`;
  return "Free delivery";
}

/** Whole-rupee check that a ₹-off offer still leaves at least ₹1 on the product. */
export function offerFitsPrice(offer: Pick<OfferInput, "type" | "value">, price: number): string | null {
  if (offer.type === "FLAT_OFF" && offer.value >= price) return "The ₹ off must be less than the selling price.";
  return null;
}

/** Per-unit discount (on the highest price the offer can apply to) must not exceed what the seller is paid. */
export function offerWithinCost(offer: Pick<OfferInput, "type" | "value">, price: number, cost: number): string | null {
  const discount = offer.type === "PERCENT_OFF" ? (price * offer.value) / 100 : offer.type === "FLAT_OFF" ? offer.value : 0;
  if (discount > cost) return "The offer discount cannot be more than your cost price, because the seller pays for the offer.";
  return null;
}

/** A code must be unique across seller offers and JEEVA store coupons (buyers type both in one box). */
export async function codeInUse(code: string, exceptPromotionId?: string): Promise<boolean> {
  const [promotion, coupon] = await Promise.all([
    db.promotion.findUnique({ where: { code }, select: { id: true } }),
    db.coupon.findUnique({ where: { code }, select: { id: true } }),
  ]);
  return Boolean(coupon || (promotion && promotion.id !== exceptPromotionId));
}

/**
 * Saves the product-form offer. A still-pending offer created for this product alone is updated in place
 * (so re-saving the form never piles up duplicates); otherwise a new offer is sent for approval.
 */
export async function saveProductOffer(sellerId: string, productId: string, offer: OfferInput) {
  const data = {
    title: offerTitle(offer.type, offer.value),
    type: offer.type,
    value: offer.type === "FREE_SHIPPING" ? 0 : offer.value,
    minOrderAmount: offer.minOrderAmount ? offer.minOrderAmount : null,
    startsAt: offer.startsAt ?? null,
    endsAt: offer.endsAt ?? null,
    code: offer.code ?? null,
  };
  const pending = await db.promotion.findFirst({
    where: { sellerId, status: "PENDING_APPROVAL", products: { every: { productId }, some: { productId } } },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (data.code && (await codeInUse(data.code, pending?.id))) throw new OfferCodeTakenError();
  if (pending) {
    return db.promotion.update({ where: { id: pending.id }, data, select: { id: true, status: true } });
  }
  return db.promotion.create({
    data: { ...data, sellerId, status: "PENDING_APPROVAL", products: { create: [{ productId }] } },
    select: { id: true, status: true },
  });
}

export class OfferCodeTakenError extends Error {
  constructor() {
    super("This coupon code is already in use. Choose another code.");
  }
}
