import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reviews waiting for moderation (or recently decided). Every review comes from a delivered purchase. */
export async function GET(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const status = request.nextUrl.searchParams.get("status");
  const filter = status === "PUBLISHED" || status === "HIDDEN" ? status : "PENDING";
  const [reviews, counts] = await Promise.all([
    db.review.findMany({
      where: { status: filter },
      orderBy: { createdAt: filter === "PENDING" ? "asc" : "desc" },
      take: 200,
      select: {
        id: true, rating: true, title: true, body: true, photos: true, status: true, createdAt: true, orderItemId: true,
        product: { select: { id: true, title: true, slug: true, seller: { select: { businessName: true, name: true } } } },
        user: { select: { name: true } },
      },
    }),
    db.review.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  return NextResponse.json({ status: filter, reviews, counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) });
}
