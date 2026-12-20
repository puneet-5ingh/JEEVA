import { db } from "@/lib/db";

export type SellerSalesSummary = { revenue: string; units: number; lines: number };

const DAY = 86400000;

// Sales from the last 30 days per seller. Cancelled orders are excluded.
export async function sellerSales30(sellerId?: string): Promise<Map<string, SellerSalesSummary>> {
  const since = new Date(Date.now() - 30 * DAY);
  const rows = await db.orderItem.groupBy({
    by: ["sellerId"],
    where: {
      sellerId: sellerId ? sellerId : { not: null },
      order: { placedAt: { gte: since }, status: { notIn: ["CANCELLED"] } },
    },
    _sum: { quantity: true, lineTotal: true },
    _count: { _all: true },
  });
  const map = new Map<string, SellerSalesSummary>();
  for (const row of rows) {
    if (!row.sellerId) continue;
    map.set(row.sellerId, {
      revenue: (row._sum.lineTotal ?? 0).toString(),
      units: row._sum.quantity ?? 0,
      lines: row._count._all,
    });
  }
  return map;
}

export const EMPTY_SALES: SellerSalesSummary = { revenue: "0", units: 0, lines: 0 };
