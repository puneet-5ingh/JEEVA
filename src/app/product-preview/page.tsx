import type { Metadata } from "next";
import { db } from "@/lib/db";
import { estimateDelivery } from "@/lib/delivery";
import ProductPreviewClient from "@/components/shop/ProductPreviewClient";

// Shown inside the product form only. It holds no product data of its own: the form sends what is typed.
export const metadata: Metadata = { title: "Product preview", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function ProductPreviewPage() {
  const shipping = await db.shippingMethod.findFirst({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { price: true, freeAbove: true, minDays: true, maxDays: true } }).catch(() => null);
  const range = shipping ? estimateDelivery(new Date(), shipping.minDays, shipping.maxDays) : null;
  const estimate = shipping && range
    ? { earliest: range.earliest.toISOString(), latest: range.latest.toISOString(), shippingPrice: Number(shipping.price), freeAbove: shipping.freeAbove === null ? null : Number(shipping.freeAbove) }
    : null;
  return <ProductPreviewClient estimate={estimate} />;
}
