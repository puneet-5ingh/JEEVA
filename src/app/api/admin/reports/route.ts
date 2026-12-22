import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Owner report queue, grouped so many reports on one listing show as one row. */
export async function GET(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const status = request.nextUrl.searchParams.get("status") === "closed" ? "closed" : "open";
  const reports = await db.contentReport.findMany({
    where: status === "open" ? { status: "OPEN" } : { status: { not: "OPEN" } },
    orderBy: { createdAt: status === "open" ? "asc" : "desc" },
    take: 300,
    select: { id: true, targetType: true, targetId: true, reason: true, details: true, status: true, resolutionNote: true, createdAt: true, resolvedAt: true },
  });
  const productIds = [...new Set(reports.filter((r) => r.targetType === "PRODUCT").map((r) => r.targetId))];
  const reviewIds = [...new Set(reports.filter((r) => r.targetType === "REVIEW").map((r) => r.targetId))];
  const [products, reviews] = await Promise.all([
    db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, title: true, slug: true, status: true, seller: { select: { businessName: true, name: true } } } }),
    db.review.findMany({ where: { id: { in: reviewIds } }, select: { id: true, rating: true, title: true, body: true, status: true, product: { select: { title: true, slug: true } } } }),
  ]);
  const productMap = new Map(products.map((p) => [p.id, p]));
  const reviewMap = new Map(reviews.map((r) => [r.id, r]));
  return NextResponse.json({
    status,
    reports: reports.map((r) => ({
      ...r,
      product: r.targetType === "PRODUCT" ? productMap.get(r.targetId) ?? null : null,
      review: r.targetType === "REVIEW" ? reviewMap.get(r.targetId) ?? null : null,
    })),
  });
}
