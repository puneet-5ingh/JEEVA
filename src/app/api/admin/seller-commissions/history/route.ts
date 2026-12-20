import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Recent saves to the category commission defaults, newest first. */
export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Owner sign-in required." }, { status: 401 });

  const rows = await db.auditLog.findMany({
    where: { action: "SELLER_CATEGORY_COMMISSION_UPDATED" },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: { id: true, createdAt: true, after: true, actor: { select: { email: true } } },
  });

  return NextResponse.json({
    success: true,
    history: rows.map((row) => ({
      id: row.id,
      createdAt: row.createdAt.toISOString(),
      actor: row.actor?.email ?? "owner",
      count: (row.after as { count?: number } | null)?.count ?? null,
    })),
  });
}
