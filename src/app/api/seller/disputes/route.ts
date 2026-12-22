import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Disputes on this seller's items only. No buyer email, phone or address. */
export async function GET() {
  const auth = await requireActiveSeller();
  if ("error" in auth) return auth.error;
  const disputes = await db.dispute.findMany({
    where: { sellerId: auth.seller.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true, reason: true, status: true, description: true, respondBy: true, resolution: true, createdAt: true, orderItemId: true,
      order: { select: { orderNumber: true, items: { where: { sellerId: auth.seller.id }, select: { id: true, titleSnapshot: true, quantity: true } } } },
      messages: { orderBy: { createdAt: "asc" }, select: { id: true, authorRole: true, body: true, createdAt: true } },
    },
  });
  return NextResponse.json({ disputes });
}
