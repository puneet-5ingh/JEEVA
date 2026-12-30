import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { lastFour } from "@/lib/seller-kyc";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = ["PENDING", "MORE_INFO", "APPROVED", "REJECTED"] as const;

/** Review queue for seller applications. Bank numbers are never returned, only the last four digits. */
export async function GET(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Owner sign-in required." }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const statusParam = params.get("status") ?? "PENDING";
  const status = (STATUSES as readonly string[]).includes(statusParam) ? (statusParam as (typeof STATUSES)[number]) : null;
  const query = (params.get("q") ?? "").trim().slice(0, 120);

  const where = {
    ...(status ? { status } : {}),
    ...(query
      ? {
          OR: [
            { businessName: { contains: query, mode: "insensitive" as const } },
            { email: { contains: query, mode: "insensitive" as const } },
            { phone: { contains: query } },
            { gstin: { contains: query, mode: "insensitive" as const } },
            { pan: { contains: query, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [applications, counts] = await Promise.all([
    db.sellerApplication.findMany({
      where,
      orderBy: { createdAt: "asc" },
      take: 200,
      select: {
        id: true,
        status: true,
        businessName: true,
        contactName: true,
        phone: true,
        email: true,
        gstin: true,
        pan: true,
        addressLine1: true,
        city: true,
        state: true,
        pincode: true,
        bankAccountHolder: true,
        bankAccountLast4: true,
        bankIfsc: true,
        documents: true,
        adminNote: true,
        reviewedAt: true,
        reviewedBy: true,
        createdAt: true,
        sellerId: true,
        user: { select: { email: true } },
      },
    }),
    db.sellerApplication.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const countMap = Object.fromEntries(STATUSES.map((item) => [item, 0])) as Record<(typeof STATUSES)[number], number>;
  for (const row of counts) countMap[row.status] = row._count._all;

  return NextResponse.json({
    success: true,
    counts: countMap,
    applications: applications.map((application) => ({
      ...application,
      bankAccountLast4: lastFour(application.bankAccountLast4),
      createdAt: application.createdAt.toISOString(),
      reviewedAt: application.reviewedAt?.toISOString() ?? null,
    })),
  });
}
