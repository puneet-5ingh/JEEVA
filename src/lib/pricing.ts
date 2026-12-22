import { db } from "@/lib/db";
import { activeDealsFor, dealPricePaise, type ActiveDeal } from "@/lib/deals";

/**
 * One pricing engine for the cart, the checkout quote and both order paths, so the price a buyer sees is
 * the price they pay.
 *
 * For each line the lowest of these wins (offers never stack):
 *   - the list price,
 *   - a JEEVA deal (JEEVA funds it),
 *   - an approved automatic seller offer: % off or ₹ off per unit (the seller funds it).
 * A seller "free shipping" offer waives delivery when every item in the cart is covered by one;
 * the waived charge is also funded by the sellers whose items are in the order.
 * A seller offer with a coupon code joins only when the buyer enters that code at checkout; it then
 * competes on the same terms (lowest price wins) and is funded by the seller in the same way.
 */

export type SellerOffer = {
  id: string; title: string; sellerId: string; type: "PERCENT_OFF" | "FLAT_OFF" | "FREE_SHIPPING";
  valuePaise: number; percentBps: number; minOrderPaise: number; productIds: Set<string>;
  /** Coupon code the buyer must enter, or null for an automatic offer. */
  code: string | null;
};
export type PricingContext = { deals: Map<string, ActiveDeal>; offersByProduct: Map<string, SellerOffer[]> };
export type PricingLineInput = { productId: string; sellerId: string | null; basePaise: number; quantity: number };
export type PricedLine = PricingLineInput & {
  unitPricePaise: number; lineTotalPaise: number;
  source: "LIST" | "DEAL" | "SELLER_OFFER";
  dealName: string | null; offerId: string | null; offerTitle: string | null;
  /** Buyer-facing description of the applied seller offer, e.g. "10% off". */
  offerText: string | null;
  /** Seller-funded price discount on this line (list − offer price) × qty. */
  sellerPriceDiscountPaise: number;
};
/** What happened to a seller coupon code the buyer entered. */
export type CodeStatus = "APPLIED" | "NOT_IN_BAG" | "MIN_NOT_MET" | "BETTER_PRICE";
export type CartPricing = {
  lines: PricedLine[]; subtotalPaise: number; freeShippingOffers: { id: string; title: string }[];
  /** List value minus what the buyer pays for items (deals + seller offers). */
  savingsPaise: number;
  /** Set only when a seller coupon code was loaded into the context. */
  code: { status: CodeStatus; title: string; minOrderPaise: number } | null;
};

export const normalizeCode = (code: string | null | undefined) => (code ?? "").trim().toUpperCase();

/** An approved seller coupon code that is running now, or null (store coupons live in the Coupon table). */
export async function findSellerCode(code: string | null | undefined, now = new Date()) {
  const value = normalizeCode(code);
  if (!/^[A-Z0-9]{3,20}$/.test(value)) return null;
  const promotion = await db.promotion.findUnique({ where: { code: value }, select: { id: true, title: true, status: true, startsAt: true, endsAt: true } });
  if (!promotion) return null;
  const running = promotion.status === "ACTIVE" && (!promotion.startsAt || promotion.startsAt <= now) && (!promotion.endsAt || promotion.endsAt > now);
  return { ...promotion, code: value, running };
}

const MAX_OFFER_BPS = 9000; // never more than 90% off
const toWholeRupee = (paise: number) => Math.round(paise / 100) * 100;

/** Price after one automatic seller offer (whole rupees, at least ₹1, never above list). */
export function offerPricePaise(basePaise: number, offer: Pick<SellerOffer, "type" | "valuePaise" | "percentBps">): number {
  if (!Number.isSafeInteger(basePaise) || basePaise <= 0) return basePaise;
  let price = basePaise;
  if (offer.type === "PERCENT_OFF") price = toWholeRupee((basePaise * (10000 - Math.min(MAX_OFFER_BPS, offer.percentBps))) / 10000);
  if (offer.type === "FLAT_OFF") price = toWholeRupee(basePaise - offer.valuePaise);
  return Math.min(basePaise, Math.max(100, price));
}

export async function loadPricingContext(productIds: string[], now = new Date(), code: string | null = null): Promise<PricingContext> {
  const enteredCode = normalizeCode(code);
  const ids = [...new Set(productIds)];
  const offersByProduct = new Map<string, SellerOffer[]>();
  if (!ids.length) return { deals: new Map(), offersByProduct };
  const [deals, promotions] = await Promise.all([
    activeDealsFor(ids, now),
    db.promotion.findMany({
      where: {
        status: "ACTIVE",
        OR: [{ code: null }, ...(enteredCode ? [{ code: enteredCode }] : [])],
        products: { some: { productId: { in: ids } } },
        AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ endsAt: null }, { endsAt: { gt: now } }] }],
      },
      select: { id: true, title: true, code: true, sellerId: true, type: true, value: true, minOrderAmount: true, products: { select: { productId: true } } },
    }),
  ]);
  for (const p of promotions) {
    const value = Number(p.value);
    const offer: SellerOffer = {
      id: p.id, title: p.title, sellerId: p.sellerId, type: p.type,
      valuePaise: Math.round(value * 100), percentBps: Math.round(value * 100), minOrderPaise: Math.round(Number(p.minOrderAmount ?? 0) * 100),
      productIds: new Set(p.products.map((x) => x.productId)),
      code: p.code,
    };
    for (const productId of offer.productIds) {
      if (!ids.includes(productId)) continue;
      const list = offersByProduct.get(productId) ?? [];
      list.push(offer);
      offersByProduct.set(productId, list);
    }
  }
  return { deals, offersByProduct };
}

/** Pure: prices every line of a cart with the context loaded above. */
export function priceLines(inputs: PricingLineInput[], ctx: PricingContext): CartPricing {
  // An offer's minimum order counts the list value of the cart items it covers.
  const coveredListPaise = new Map<string, number>();
  for (const line of inputs) {
    for (const offer of ctx.offersByProduct.get(line.productId) ?? []) {
      coveredListPaise.set(offer.id, (coveredListPaise.get(offer.id) ?? 0) + line.basePaise * line.quantity);
    }
  }
  const qualifies = (offer: SellerOffer) => (coveredListPaise.get(offer.id) ?? 0) >= offer.minOrderPaise;

  const lines: PricedLine[] = inputs.map((line) => {
    let best: PricedLine = { ...line, unitPricePaise: line.basePaise, lineTotalPaise: line.basePaise * line.quantity, source: "LIST", dealName: null, offerId: null, offerTitle: null, offerText: null, sellerPriceDiscountPaise: 0 };
    const deal = ctx.deals.get(line.productId);
    if (deal) {
      const price = dealPricePaise(line.basePaise, deal.bps);
      if (price < best.unitPricePaise) best = { ...best, unitPricePaise: price, lineTotalPaise: price * line.quantity, source: "DEAL", dealName: deal.name };
    }
    for (const offer of ctx.offersByProduct.get(line.productId) ?? []) {
      // A seller can only discount their own products.
      if (offer.type === "FREE_SHIPPING" || offer.sellerId !== line.sellerId || !qualifies(offer)) continue;
      const price = offerPricePaise(line.basePaise, offer);
      if (price < best.unitPricePaise) {
        best = { ...best, unitPricePaise: price, lineTotalPaise: price * line.quantity, source: "SELLER_OFFER", dealName: null, offerId: offer.id, offerTitle: offer.title, offerText: offer.code ? `${offerLabel(offer)} · code ${offer.code}` : offerLabel(offer), sellerPriceDiscountPaise: (line.basePaise - price) * line.quantity };
      }
    }
    return best;
  });

  // Free delivery only when every item is covered by a qualifying free-shipping offer of its own seller.
  const used = new Map<string, string>();
  const allCovered = lines.length > 0 && lines.every((line) => {
    const offer = (ctx.offersByProduct.get(line.productId) ?? []).find((o) => o.type === "FREE_SHIPPING" && o.sellerId === line.sellerId && qualifies(o));
    if (offer) used.set(offer.id, offer.title);
    return Boolean(offer);
  });
  const freeShippingOffers = allCovered ? [...used.entries()].map(([id, title]) => ({ id, title })) : [];

  // Report on an entered seller code: applied, not for these items, minimum not met, or beaten by a lower price.
  const codeOffers = [...new Map([...ctx.offersByProduct.values()].flat().filter((offer) => offer.code).map((offer) => [offer.id, offer])).values()];
  let code: CartPricing["code"] = null;
  if (codeOffers.length) {
    const ids = new Set(codeOffers.map((offer) => offer.id));
    const first = codeOffers[0]!;
    const inBag = codeOffers.filter((offer) => inputs.some((line) => offer.productIds.has(line.productId) && offer.sellerId === line.sellerId));
    const applied = lines.some((line) => line.offerId && ids.has(line.offerId)) || freeShippingOffers.some((offer) => ids.has(offer.id));
    const status: CodeStatus = applied ? "APPLIED" : !inBag.length ? "NOT_IN_BAG" : !inBag.some(qualifies) ? "MIN_NOT_MET" : "BETTER_PRICE";
    code = { status, title: first.title, minOrderPaise: Math.min(...(inBag.length ? inBag : codeOffers).map((offer) => offer.minOrderPaise)) };
  }

  return {
    lines,
    subtotalPaise: lines.reduce((sum, line) => sum + line.lineTotalPaise, 0),
    freeShippingOffers,
    savingsPaise: lines.reduce((sum, line) => sum + (line.basePaise - line.unitPricePaise) * line.quantity, 0),
    code,
  };
}

/** Buyer-facing text for a seller code result. */
export function codeMessage(code: string, result: NonNullable<CartPricing["code"]>): string {
  const min = `₹${(result.minOrderPaise / 100).toLocaleString("en-IN")}`;
  if (result.status === "APPLIED") return `${code}: ${result.title} applied to eligible items`;
  if (result.status === "NOT_IN_BAG") return `${code} is not valid for the items in your bag.`;
  if (result.status === "MIN_NOT_MET") return `${code} needs ${min} or more of eligible items in your bag.`;
  return `${code}: your bag already has a better price on these items, so the code is not needed.`;
}

/** Splits a waived delivery charge across lines by value (largest remainder), for seller funding. */
export function splitWaivedShipping(lines: { lineTotalPaise: number }[], waivedPaise: number): number[] {
  if (!lines.length || waivedPaise <= 0) return lines.map(() => 0);
  const total = lines.reduce((sum, l) => sum + l.lineTotalPaise, 0);
  const exact = lines.map((l) => (total ? (waivedPaise * l.lineTotalPaise) / total : waivedPaise / lines.length));
  const shares = exact.map(Math.floor);
  let left = waivedPaise - shares.reduce((s, v) => s + v, 0);
  const order = exact.map((v, i) => ({ i, f: v - Math.floor(v) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (const { i } of order) { if (left <= 0) break; shares[i]! += 1; left -= 1; }
  return shares;
}

/** Convenience for server code: load the context and price the lines in one call. */
export async function priceCart(inputs: PricingLineInput[], options: { now?: Date; code?: string | null } = {}): Promise<CartPricing> {
  return priceLines(inputs, await loadPricingContext(inputs.map((i) => i.productId), options.now ?? new Date(), options.code ?? null));
}

/** Seller offers on one product that the store should mention (the seller must own the product). */
export function offersForProduct(ctx: PricingContext, productId: string, sellerId: string | null): SellerOffer[] {
  return (ctx.offersByProduct.get(productId) ?? []).filter((offer) => offer.sellerId === sellerId);
}

/** Human text for an offer, e.g. "10% off", "₹150 off on ₹1,500+", "Free delivery". */
export function offerLabel(offer: Pick<SellerOffer, "type" | "valuePaise" | "minOrderPaise">): string {
  const rupees = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
  const base = offer.type === "PERCENT_OFF" ? `${offer.valuePaise / 100}% off` : offer.type === "FLAT_OFF" ? `${rupees(offer.valuePaise)} off` : "Free delivery";
  return offer.minOrderPaise > 0 ? `${base} on ${rupees(offer.minOrderPaise)}+` : base;
}

type StoreRow = { id: string; price: { toString(): string }; compareAtPrice: { toString(): string } | null; sellerId?: string | null };

/**
 * Store pages: replaces each product's price with what one unit costs at checkout (deal or seller offer,
 * whichever is lower) and moves the original price to the struck-through price.
 */
export async function withStorePricing<T extends StoreRow>(rows: T[], now = new Date()): Promise<(T & { dealBadge?: string; dealEndsAt?: Date; offerBadge?: string })[]> {
  if (!rows.length) return rows;
  const ctx = await loadPricingContext(rows.map((row) => row.id), now);
  if (!ctx.deals.size && !ctx.offersByProduct.size) return rows;
  // Seller offers apply only to the seller's own products; look the seller up when the row lacks it.
  const missing = rows.filter((row) => row.sellerId === undefined && ctx.offersByProduct.has(row.id)).map((row) => row.id);
  const sellerOf = new Map<string, string | null>(rows.map((row) => [row.id, row.sellerId ?? null]));
  if (missing.length) {
    for (const product of await db.product.findMany({ where: { id: { in: missing } }, select: { id: true, sellerId: true } })) sellerOf.set(product.id, product.sellerId);
  }
  const { Prisma } = await import("@prisma/client");
  return rows.map((row) => {
    const basePaise = Math.round(Number(row.price.toString()) * 100);
    const sellerId = sellerOf.get(row.id) ?? null;
    const line = priceLines([{ productId: row.id, sellerId, basePaise, quantity: 1 }], ctx).lines[0]!;
    const freeDelivery = offersForProduct(ctx, row.id, sellerId).find((offer) => offer.type === "FREE_SHIPPING" && offer.minOrderPaise <= basePaise);
    if (line.unitPricePaise >= basePaise) return freeDelivery ? { ...row, offerBadge: "Free delivery offer" } : row;
    const was = row.compareAtPrice && Number(row.compareAtPrice.toString()) > Number(row.price.toString()) ? row.compareAtPrice : row.price;
    const percent = Math.round(((basePaise - line.unitPricePaise) / basePaise) * 100);
    const applied = line.offerId ? offersForProduct(ctx, row.id, sellerId).find((offer) => offer.id === line.offerId) : undefined;
    const badge = line.source === "DEAL" ? `Deal · ${percent}% off` : `Offer · ${applied ? offerLabel(applied) : `${percent}% off`}`;
    const deal = line.source === "DEAL" ? ctx.deals.get(row.id) : undefined;
    return {
      ...row,
      price: new Prisma.Decimal((line.unitPricePaise / 100).toFixed(2)) as unknown as T["price"],
      compareAtPrice: was as T["compareAtPrice"],
      ...("badge" in row ? { badge } : {}),
      ...(deal ? { dealBadge: badge, dealEndsAt: deal.endsAt } : { offerBadge: badge }),
    };
  });
}
