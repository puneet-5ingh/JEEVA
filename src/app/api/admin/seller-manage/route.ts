import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { EMPTY_SALES, sellerSales30 } from "@/lib/seller-manage-sales";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Owner only. Lists every seller with product counts per status, last product added and 30-day sales.
export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [sellers, grouped, sales] = await Promise.all([
    db.seller.findMany({
      orderBy: { createdAt: "desc" },
      take: 500,
      select: {
        id: true, name: true, businessName: true, email: true, phone: true, gstin: true, status: true,
        commissionType: true, commissionValue: true, settlementMode: true, createdAt: true, approvedAt: true,
        user: { select: { email: true, name: true } },
        _count: { select: { pickupAddresses: true } },
      },
    }),
    db.product.groupBy({
      by: ["sellerId", "status"],
      where: { sellerId: { not: null }, deletedAt: null },
      _count: { _all: true },
      _max: { createdAt: true },
    }),
    sellerSales30(),
  ]);

  const buckets = new Map<string, { total: number; last: Date | null; byStatus: Record<string, number> }>();
  for (const row of grouped) {
    if (!row.sellerId) continue;
    const bucket = buckets.get(row.sellerId) ?? { total: 0, last: null, byStatus: {} };
    const count = row._count._all;
    bucket.total += count;
    bucket.byStatus[row.status] = (bucket.byStatus[row.status] ?? 0) + count;
    const created = row._max.createdAt;
    if (created && (!bucket.last || created > bucket.last)) bucket.last = created;
    buckets.set(row.sellerId, bucket);
  }

  return NextResponse.json({
    sellers: sellers.map((seller) => {
      const bucket = buckets.get(seller.id);
      const byStatus = bucket?.byStatus ?? {};
      return {
        id: seller.id,
        name: seller.name,
        businessName: seller.businessName,
        email: seller.email,
        phone: seller.phone,
        gstin: seller.gstin,
        status: seller.status,
        commissionType: seller.commissionType,
        commissionValue: seller.commissionValue?.toString() ?? null,
        settlementMode: seller.settlementMode,
        createdAt: seller.createdAt.toISOString(),
        approvedAt: seller.approvedAt?.toISOString() ?? null,
        loginEmail: seller.user?.email ?? null,
        loginName: seller.user?.name ?? null,
        pickupCount: seller._count.pickupAddresses,
        lastProductAt: bucket?.last?.toISOString() ?? null,
        counts: {
          total: bucket?.total ?? 0,
          ACTIVE: byStatus.ACTIVE ?? 0,
          PENDING_APPROVAL: byStatus.PENDING_APPROVAL ?? 0,
          DRAFT: byStatus.DRAFT ?? 0,
          ARCHIVED: byStatus.ARCHIVED ?? 0,
        },
        sales30: sales.get(seller.id) ?? EMPTY_SALES,
      };
    }),
  }, { headers: { "Cache-Control": "no-store" } });
}
