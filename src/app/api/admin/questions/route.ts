import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireOwner } from "@/lib/admin-api";

export const dynamic = "force-dynamic";

/** Buyer questions across the store. Questions on JEEVA's own products have no seller and wait for the owner. */
export async function GET(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("error" in auth) return auth.error;
  const raw = request.nextUrl.searchParams.get("status");
  const status = raw === "ANSWERED" || raw === "HIDDEN" ? raw : "OPEN";
  const [questions, counts] = await Promise.all([
    db.customerQuestion.findMany({
      where: { status },
      orderBy: { createdAt: status === "OPEN" ? "asc" : "desc" },
      take: 200,
      select: {
        id: true, question: true, answer: true, status: true, askerName: true, createdAt: true, answeredAt: true, answeredById: true,
        product: { select: { id: true, title: true, slug: true } },
        seller: { select: { name: true, businessName: true } },
      },
    }),
    db.customerQuestion.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  return NextResponse.json({ status, questions, counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) });
}
