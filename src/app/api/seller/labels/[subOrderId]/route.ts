import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A seller can download, never generate, the shipping label, and only for their own parcel.
// Parcels are created per seller (shipment.sellerId), so this never returns another seller's label.
export async function GET(_request: NextRequest, context: { params: Promise<{ subOrderId: string }> }) {
  const session = await requireActiveSeller();
  if ("error" in session) return session.error;
  const { subOrderId } = await context.params;

  const subOrder = await db.sellerSubOrder.findFirst({
    where: { id: subOrderId, sellerId: session.seller.id },
    select: { orderId: true },
  });
  if (!subOrder) return NextResponse.json({ error: "Order not found." }, { status: 404 });

  const shipment = await db.shipment.findFirst({
    where: { orderId: subOrder.orderId, sellerId: session.seller.id, cancelledAt: null },
    orderBy: { createdAt: "desc" },
    select: { labelUrl: true },
  });
  // Owner/admin generates the label. The seller only downloads it, and never triggers a courier call.
  if (!shipment?.labelUrl || !shipment.labelUrl.startsWith("https://")) {
    return NextResponse.json({ error: "The label is not ready yet. The store owner generates it after booking." }, { status: 404 });
  }
  return NextResponse.redirect(shipment.labelUrl);
}
