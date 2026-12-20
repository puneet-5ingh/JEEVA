import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Owner only: open cancellation requests raised by sellers, with that seller's items for each order.
export async function GET() {
  if (!(await getOwnerSession())) return NextResponse.json({ error: "Owner sign-in required." }, { status: 401 });

  const rows = await db.sellerSubOrder.findMany({
    where: { cancellationRequestedAt: { not: null }, cancelledAt: null },
    orderBy: { cancellationRequestedAt: "asc" },
    take: 200,
    select: {
      id: true,
      orderId: true,
      sellerId: true,
      status: true,
      cancellationRequestedAt: true,
      cancellationReason: true,
      order: { select: { orderNumber: true, status: true, grandTotal: true, placedAt: true } },
    },
  });

  const orderIds = [...new Set(rows.map((row) => row.orderId))];
  const items = orderIds.length === 0 ? [] : await db.orderItem.findMany({
    where: { orderId: { in: orderIds } },
    select: { orderId: true, sellerId: true, sellerNameSnapshot: true, titleSnapshot: true, skuSnapshot: true, quantity: true },
  });

  return NextResponse.json({
    requests: rows.map((row) => {
      const own = items.filter((item) => item.orderId === row.orderId && item.sellerId === row.sellerId);
      return {
        id: row.id,
        status: row.status,
        requestedAt: row.cancellationRequestedAt,
        reason: row.cancellationReason,
        orderNumber: row.order.orderNumber,
        orderStatus: row.order.status,
        orderTotal: row.order.grandTotal.toString(),
        placedAt: row.order.placedAt,
        sellerName: own.find((item) => item.sellerNameSnapshot)?.sellerNameSnapshot ?? "Seller",
        items: own.map((item) => ({ title: item.titleSnapshot, sku: item.skuSnapshot, quantity: item.quantity })),
      };
    }),
  });
}
