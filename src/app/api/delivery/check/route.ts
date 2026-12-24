import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { estimateDelivery } from "@/lib/delivery";
import { productDelivery } from "@/lib/delivery-live";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// Product page "Check delivery": asks Shiprocket live for this product's pickup → the shopper's PIN when live
// checks are on (cached), otherwise the owner's PIN list; the owner's overrides always win. Books nothing.
export async function GET(request: Request) {
  const limited = rateLimit(`delivery-check:${clientKey(request)}`, 30, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Too many checks. Please wait a minute." }, { status: 429 });

  const pincode = (new URL(request.url).searchParams.get("pincode") ?? "").trim();
  if (!/^[1-9][0-9]{5}$/.test(pincode)) return NextResponse.json({ error: "Enter a valid 6-digit PIN code." }, { status: 400 });

  const productId = (new URL(request.url).searchParams.get("productId") ?? "").trim().slice(0, 40) || null;
  const [area, method] = await Promise.all([
    productDelivery(productId, pincode),
    db.shippingMethod.findFirst({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { name: true, price: true, freeAbove: true, minDays: true, maxDays: true } }),
  ]);
  if (!area.serviceable || !method) {
    return NextResponse.json({ pincode, serviceable: false, message: `We do not deliver to ${pincode} yet.` });
  }
  // Courier days, when known, set the window: fastest courier as the earliest, plus a day of handling as the latest.
  const minDays = area.etaDays ?? method.minDays;
  const maxDays = area.etaDays !== null ? area.etaDays + (area.source === "SHIPROCKET" ? 1 : 0) : method.maxDays;
  const delivery = estimateDelivery(new Date(), minDays, maxDays);
  return NextResponse.json({
    pincode,
    serviceable: true,
    place: [area.city, area.state].filter(Boolean).join(", ") || null,
    codAvailable: area.codAvailable,
    earliest: delivery.earliest.toISOString(),
    latest: delivery.latest.toISOString(),
    shippingPrice: Number(method.price),
    freeAbove: method.freeAbove === null ? null : Number(method.freeAbove),
    live: area.source === "SHIPROCKET",
  });
}
