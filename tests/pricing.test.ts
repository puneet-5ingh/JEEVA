import { describe, expect, it } from "vitest";
import type { PricingContext, SellerOffer } from "@/lib/pricing";

type OfferSpec = { id: string; seller: string; type: SellerOffer["type"]; value?: number; min?: number; products: string[]; code?: string };
const offer = (o: OfferSpec): SellerOffer => ({
  id: o.id, title: o.id, sellerId: o.seller, type: o.type,
  valuePaise: (o.value ?? 0) * 100, percentBps: (o.value ?? 0) * 100, minOrderPaise: (o.min ?? 0) * 100,
  productIds: new Set(o.products), code: o.code ?? null,
});
function context(offers: SellerOffer[], deals: PricingContext["deals"] = new Map()): PricingContext {
  const offersByProduct = new Map<string, SellerOffer[]>();
  for (const o of offers) for (const id of o.productIds) offersByProduct.set(id, [...(offersByProduct.get(id) ?? []), o]);
  return { deals, offersByProduct };
}
const line = (productId: string, sellerId: string, rupees: number, quantity = 1) => ({ productId, sellerId, basePaise: rupees * 100, quantity });

describe("seller offers at checkout", async () => {
  const { priceLines, splitWaivedShipping, offerPricePaise } = await import("@/lib/pricing");

  it("applies % off and records the seller-funded discount", () => {
    const r = priceLines([line("A", "S1", 999, 2)], context([offer({ id: "p", seller: "S1", type: "PERCENT_OFF", value: 10, products: ["A"] })]));
    expect(r.lines[0]!.unitPricePaise).toBe(89900);
    expect(r.lines[0]!.sellerPriceDiscountPaise).toBe(20000);
    expect(r.subtotalPaise).toBe(179800);
  });
  it("applies ₹ off, never below ₹1", () => {
    expect(offerPricePaise(99900, { type: "FLAT_OFF", valuePaise: 15000, percentBps: 0 })).toBe(84900);
    expect(offerPricePaise(5000, { type: "FLAT_OFF", valuePaise: 9900, percentBps: 0 })).toBe(100);
  });
  it("respects the minimum order on the covered items", () => {
    const ctx = context([offer({ id: "m", seller: "S1", type: "FLAT_OFF", value: 150, min: 1500, products: ["A"] })]);
    expect(priceLines([line("A", "S1", 999)], ctx).lines[0]!.unitPricePaise).toBe(99900);
    expect(priceLines([line("A", "S1", 999, 2)], ctx).lines[0]!.unitPricePaise).toBe(84900);
  });
  it("never stacks with a deal; the lower price wins and JEEVA funds a deal", () => {
    const ctx = context([offer({ id: "p", seller: "S1", type: "PERCENT_OFF", value: 10, products: ["A"] })], new Map([["A", { flashSaleId: "d", name: "Deal", bps: 2000, endsAt: new Date() }]]));
    const r = priceLines([line("A", "S1", 999)], ctx);
    expect(r.lines[0]!.source).toBe("DEAL");
    expect(r.lines[0]!.sellerPriceDiscountPaise).toBe(0);
  });
  it("ignores an offer on another seller's product", () => {
    const r = priceLines([line("A", "S2", 999)], context([offer({ id: "x", seller: "S1", type: "PERCENT_OFF", value: 50, products: ["A"] })]));
    expect(r.lines[0]!.unitPricePaise).toBe(99900);
  });
  it("gives free delivery only when every item is covered", () => {
    const ctx = context([offer({ id: "fs", seller: "S1", type: "FREE_SHIPPING", products: ["A"] })]);
    expect(priceLines([line("A", "S1", 999)], ctx).freeShippingOffers).toHaveLength(1);
    expect(priceLines([line("A", "S1", 999), line("B", "S2", 500)], ctx).freeShippingOffers).toHaveLength(0);
  });
  it("splits a waived delivery charge exactly", () => {
    const shares = splitWaivedShipping([{ lineTotalPaise: 200 }, { lineTotalPaise: 100 }], 9900);
    expect(shares).toEqual([6600, 3300]);
  });
  it("reports what happened to a seller coupon code", () => {
    const code = (o: Partial<OfferSpec>) => offer({ id: "c", seller: "S1", type: "PERCENT_OFF", value: 20, products: ["A"], code: "SAVE20", ...o });
    expect(priceLines([line("A", "S1", 999)], context([code({})])).code?.status).toBe("APPLIED");
    expect(priceLines([line("A", "S1", 999)], context([code({ min: 2000 })])).code?.status).toBe("MIN_NOT_MET");
    const better = context([code({ value: 10 }), offer({ id: "auto", seller: "S1", type: "PERCENT_OFF", value: 20, products: ["A"] })]);
    expect(priceLines([line("A", "S1", 999)], better).code?.status).toBe("BETTER_PRICE");
  });
});

describe("offer rules for sellers", async () => {
  const { offerFitsPrice, offerWithinCost, offerInputSchema } = await import("@/lib/seller-offers");
  it("keeps ₹ off below the price and the discount within the seller's cost", () => {
    expect(offerFitsPrice({ type: "FLAT_OFF", value: 1000 }, 999)).not.toBeNull();
    expect(offerWithinCost({ type: "PERCENT_OFF", value: 50 }, 1000, 400)).not.toBeNull();
    expect(offerWithinCost({ type: "PERCENT_OFF", value: 30 }, 1000, 400)).toBeNull();
  });
  it("validates percent and code", () => {
    expect(offerInputSchema.safeParse({ type: "PERCENT_OFF", value: 95 }).success).toBe(false);
    expect(offerInputSchema.safeParse({ type: "PERCENT_OFF", value: 10, code: "save10" }).data?.code).toBe("SAVE10");
    expect(offerInputSchema.safeParse({ type: "PERCENT_OFF", value: 10, code: "a!" }).success).toBe(false);
  });
});
