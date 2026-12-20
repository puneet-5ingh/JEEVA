import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  FULFILMENT_STATUSES,
  requireActiveSeller,
  shipToSummary,
  syncSellerSubOrders,
  type FulfilmentStatus,
} from "@/lib/seller-fulfilment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ItemRow = {
  orderId: string;
  titleSnapshot: string;
  skuSnapshot: string;
  sizeSnapshot: string | null;
  colorSnapshot: string | null;
  quantity: number;
};

// This seller's sub-orders, with only this seller's items for each order.
export async function GET(request: NextRequest) {
  const session = await requireActiveSeller();
  if ("error" in session) return session.error;
  const sellerId = session.seller.id;
  await syncSellerSubOrders(sellerId);

  const requested = request.nextUrl.searchParams.get("status") ?? "";
  const filter = (FULFILMENT_STATUSES as readonly string[]).includes(requested) ? (requested as FulfilmentStatus) : null;

  const [subOrders, grouped] = await Promise.all([
    db.sellerSubOrder.findMany({
      where: { sellerId, ...(filter ? { status: filter } : {}) },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        orderId: true,
        status: true,
        acceptedAt: true,
        packedAt: true,
        readyAt: true,
        cancelledAt: true,
        cancellationRequestedAt: true,
        cancellationReason: true,
        createdAt: true,
        order: { select: { orderNumber: true, placedAt: true, status: true, shippingAddress: true } },
      },
    }),
    db.sellerSubOrder.groupBy({ by: ["status"], where: { sellerId }, _count: { _all: true } }),
  ]);

  const orderIds = [...new Set(subOrders.map((row) => row.orderId))];
  const items: ItemRow[] = orderIds.length === 0 ? [] : await db.orderItem.findMany({
    where: { sellerId, orderId: { in: orderIds } },
    select: { orderId: true, titleSnapshot: true, skuSnapshot: true, sizeSnapshot: true, colorSnapshot: true, quantity: true },
  });
  const itemsByOrder = new Map<string, ItemRow[]>();
  for (const item of items) {
    const list = itemsByOrder.get(item.orderId) ?? [];
    list.push(item);
    itemsByOrder.set(item.orderId, list);
  }

  const counts: Record<FulfilmentStatus, number> = { NEW: 0, ACCEPTED: 0, PACKED: 0, READY_TO_SHIP: 0, CANCELLED: 0 };
  for (const row of grouped) counts[row.status] += row._count._all;

  return NextResponse.json({
    counts,
    subOrders: subOrders.map((row) => ({
      id: row.id,
      status: row.status,
      createdAt: row.createdAt,
      acceptedAt: row.acceptedAt,
      packedAt: row.packedAt,
      readyAt: row.readyAt,
      cancelledAt: row.cancelledAt,
      cancellationRequestedAt: row.cancellationRequestedAt,
      cancellationReason: row.cancellationReason,
      orderNumber: row.order.orderNumber,
      placedAt: row.order.placedAt,
      orderStatus: row.order.status,
      shipTo: shipToSummary(row.order.shippingAddress),
      items: (itemsByOrder.get(row.orderId) ?? []).map((item) => ({
        titleSnapshot: item.titleSnapshot,
        skuSnapshot: item.skuSnapshot,
        sizeSnapshot: item.sizeSnapshot,
        colorSnapshot: item.colorSnapshot,
        quantity: item.quantity,
      })),
    })),
  });
}
