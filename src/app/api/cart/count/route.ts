import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// Light number for the header bag badge: units in the bag (saved-for-later excluded). No prices are computed.
export async function GET() {
  const token = (await cookies()).get("jeeva_cart")?.value;
  if (!token) return NextResponse.json({ count: 0 }, { headers: { "Cache-Control": "no-store" } });
  const sum = await db.cartItem.aggregate({ where: { cart: { guestToken: token }, savedForLater: false }, _sum: { quantity: true } });
  return NextResponse.json({ count: sum._sum.quantity ?? 0 }, { headers: { "Cache-Control": "no-store" } });
}
