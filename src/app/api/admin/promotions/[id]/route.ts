import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("reject"), reason: z.string().trim().min(3).max(300) }),
]);

// Owner-only. Seller promotions go live only after this approval. Money rules are not changed here.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const before = await db.promotion.findUnique({ where: { id }, select: { status: true } });
  if (!before) return NextResponse.json({ error: "Promotion not found." }, { status: 404 });

  const data =
    parsed.data.action === "approve"
      ? { status: "ACTIVE" as const, reviewedAt: new Date(), reviewedById: owner.id, rejectionReason: null }
      : { status: "REJECTED" as const, reviewedAt: new Date(), reviewedById: owner.id, rejectionReason: parsed.data.reason };

  const result = await db.$transaction(async (tx) => {
    const updated = await tx.promotion.updateMany({ where: { id, status: "PENDING_APPROVAL" }, data });
    if (updated.count) {
      await tx.auditLog.create({
        data: {
          actorId: owner.id,
          action: parsed.data.action === "approve" ? "PROMOTION_APPROVED" : "PROMOTION_REJECTED",
          entity: "Promotion",
          entityId: id,
          before: { status: before.status },
          after: { status: data.status },
        },
      });
    }
    return updated.count;
  });
  if (!result) return NextResponse.json({ error: "Only pending promotions can be reviewed." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
