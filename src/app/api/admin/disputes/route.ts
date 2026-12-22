import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { OPEN_DISPUTE_STATUSES } from "@/lib/disputes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Owner dispute queue. Open disputes oldest first, so nothing waits too long. */
export async function GET(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const tab = request.nextUrl.searchParams.get("tab") === "resolved" ? "resolved" : "open";
  const where: Prisma.DisputeWhereInput = tab === "open" ? { status: { in: OPEN_DISPUTE_STATUSES } } : { status: { notIn: OPEN_DISPUTE_STATUSES } };
  const [disputes, openCount, overdue] = await Promise.all([
    db.dispute.findMany({
      where,
      orderBy: { createdAt: tab === "open" ? "asc" : "desc" },
      take: 200,
      select: {
        id: true, reason: true, status: true, description: true, respondBy: true, resolution: true, resolvedAmount: true, resolvedAt: true, createdAt: true, orderItemId: true,
        order: { select: { id: true, orderNumber: true, grandTotal: true, status: true, items: { select: { id: true, titleSnapshot: true, lineTotal: true, quantity: true } } } },
        user: { select: { name: true, email: true } },
        seller: { select: { id: true, name: true, businessName: true } },
        messages: { orderBy: { createdAt: "asc" }, select: { id: true, authorRole: true, body: true, createdAt: true } },
      },
    }),
    db.dispute.count({ where: { status: { in: OPEN_DISPUTE_STATUSES } } }),
    db.dispute.count({ where: { status: "OPEN", respondBy: { lt: new Date() } } }),
  ]);
  return NextResponse.json({
    tab,
    openCount,
    overdue,
    disputes: disputes.map((d) => ({
      ...d,
      resolvedAmount: d.resolvedAmount?.toString() ?? null,
      order: { ...d.order, grandTotal: d.order.grandTotal.toString(), items: d.order.items.map((i) => ({ ...i, lineTotal: i.lineTotal.toString() })) },
    })),
  });
}
