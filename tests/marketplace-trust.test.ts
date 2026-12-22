import { describe, expect, it } from "vitest";
import { checkListing, blockingIssues, imageDimensions } from "@/lib/listing-checks";
import { disputeEligibility, heldByDisputeWhere } from "@/lib/disputes";
import { scoreSeller } from "@/lib/seller-rating";

const listing = {
  title: "Cotton Kurta for Women",
  description: "Soft cotton kurta with a relaxed fit, three quarter sleeves and side slits. Machine wash cold, dry in shade.",
  imageCount: 4,
  specCount: 3,
  price: 899,
  variants: [{ size: "M", stock: 5 }],
  weightGrams: 300,
};

describe("listing auto-checks", () => {
  it("passes a complete listing", () => {
    expect(checkListing(listing)).toEqual([]);
  });
  it("does not mistake colour names for prohibited items", () => {
    expect(blockingIssues(checkListing({ ...listing, title: "Wine Red Silk Saree" }))).toEqual([]);
  });
  it("blocks counterfeit goods and contact details", () => {
    expect(blockingIssues(checkListing({ ...listing, title: "Designer bag first copy" })).map((i) => i.code)).toContain("PROHIBITED");
    expect(blockingIssues(checkListing({ ...listing, description: `${listing.description} Call 9876543210 for bulk.` })).map((i) => i.code)).toContain("CONTACT_DETAILS");
  });
  it("warns about thin listings without blocking them", () => {
    const issues = checkListing({ ...listing, imageCount: 1, specCount: 0, description: "Nice kurta for daily wear" });
    expect(blockingIssues(issues)).toEqual([]);
    expect(issues.map((i) => i.code)).toEqual(expect.arrayContaining(["FEW_IMAGES", "NO_SPECS", "SHORT_DESCRIPTION"]));
  });
  it("reads PNG dimensions from the header", () => {
    const png = Buffer.alloc(24);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(800, 16);
    png.writeUInt32BE(1000, 20);
    expect(imageDimensions(png)).toEqual({ width: 800, height: 1000 });
  });
});

describe("dispute eligibility", () => {
  const now = new Date("2026-12-22T00:00:00Z");
  it("refuses orders that have not shipped", () => {
    expect(disputeEligibility({ status: "CONFIRMED", placedAt: now }, now).ok).toBe(false);
  });
  it("accepts shipped and delivered orders inside the window", () => {
    expect(disputeEligibility({ status: "SHIPPED", placedAt: now }, now).ok).toBe(true);
    expect(disputeEligibility({ status: "DELIVERED", placedAt: new Date(now.getTime() - 10 * 86_400_000) }, now).ok).toBe(true);
  });
  it("refuses after 45 days", () => {
    expect(disputeEligibility({ status: "DELIVERED", placedAt: new Date(now.getTime() - 46 * 86_400_000) }, now).ok).toBe(false);
  });
  it("holds payables only for open disputes on the item or the seller's whole order", () => {
    const where = heldByDisputeWhere({ id: "item1", orderId: "order1", sellerId: "seller1" });
    expect(where.orderId).toBe("order1");
    expect(where.OR).toEqual([{ orderItemId: "item1" }, { orderItemId: null, sellerId: "seller1" }]);
  });
});

describe("Trusted Seller badge", () => {
  const good = { orders: 20, readyOnTime: 19, readyTotal: 20, sellerCancelled: 0, itemsDelivered: 40, itemsReturned: 2, reviewCount: 10, reviewAverage: 4.5 };
  it("is given when every rule is met", () => {
    expect(scoreSeller(good).trusted).toBe(true);
  });
  it("needs enough orders", () => {
    expect(scoreSeller({ ...good, orders: 5 }).trusted).toBe(false);
  });
  it("is withheld for late dispatch, high returns or low ratings", () => {
    expect(scoreSeller({ ...good, readyOnTime: 15 }).trusted).toBe(false);
    expect(scoreSeller({ ...good, itemsReturned: 10 }).trusted).toBe(false);
    expect(scoreSeller({ ...good, reviewAverage: 3.2 }).trusted).toBe(false);
  });
  it("ignores the rating until there are enough reviews", () => {
    expect(scoreSeller({ ...good, reviewCount: 2, reviewAverage: 2 }).trusted).toBe(true);
  });
});

describe("deal pricing", () => {
  it("takes the percentage off and rounds to whole rupees", async () => {
    const { dealPricePaise, percentToBps } = await import("@/lib/deals");
    expect(dealPricePaise(99900, percentToBps(10))).toBe(89900);
    expect(dealPricePaise(124900, percentToBps(15))).toBe(106200);
  });
  it("never raises a price and ignores missing or zero deals", async () => {
    const { dealPricePaise, percentToBps } = await import("@/lib/deals");
    expect(dealPricePaise(50000, undefined)).toBe(50000);
    expect(dealPricePaise(50000, 0)).toBe(50000);
    expect(percentToBps(95)).toBe(9000);
  });
});
