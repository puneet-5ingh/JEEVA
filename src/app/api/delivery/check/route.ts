import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { estimateDelivery } from "@/lib/delivery";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

// Product page "Check delivery": reads the owner's PIN list (the same list checkout enforces) and the
// default delivery option. Read-only: it never adds a PIN code or books anything.
export async function GET(request: Request) {
  const limited = rateLimit(`delivery-check:${clientKey(request)}`, 30, 60_000);
  if (!limited.ok) return NextResponse.json({ error: "Too many checks. Please wait a minute." }, { status: 429 });

  const pincode = (new URL(request.url).searchParams.get("pincode") ?? "").trim();
  if (!/^[1-9][0-9]{5}$/.test(pincode)) return NextResponse.json({ error: "Enter a valid 6-digit PIN code." }, { status: 400 });

  const [area, method] = await Promise.all([
    db.pincodeServiceability.findUnique({ where: { pincode }, select: { city: true, state: true, isServiceable: true, codAvailable: true, etaDays: true } }),
    db.shippingMethod.findFirst({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { name: true, price: true, freeAbove: true, minDays: true, maxDays: true } }),
  ]);
  if (!area || !area.isServiceable || !method) {
    return NextResponse.json({ pincode, serviceable: false, message: `We do not deliver to ${pincode} yet.` });
  }
  const minDays = area.etaDays ?? method.minDays;
  const maxDays = area.etaDays ?? method.maxDays;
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
  });
}
