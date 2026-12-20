import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const actionSchema = z.object({
  action: z.enum(["approve", "reject", "archive", "restore"]),
  note: z.string().trim().max(500).optional(),
});

const EXPECTED_STATUS = { approve: "PENDING_APPROVAL", reject: "PENDING_APPROVAL", archive: "ACTIVE", restore: "ARCHIVED" } as const;

// Owner only. Moderation for seller-added products:
// approve / reject (waiting approval), archive (live -> hidden), restore (archived -> live).
export async function PATCH(request: NextRequest, context: { params: Promise<{ productId: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { productId } = await context.params;

  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { action, note } = parsed.data;

  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true, status: true, sellerId: true, deletedAt: true, seller: { select: { status: true } } },
  });
  if (!product || product.deletedAt || !product.sellerId) {
    return NextResponse.json({ error: "Seller product not found." }, { status: 404 });
  }

  if (action === "reject" && !note) return NextResponse.json({ error: "Write a short reason for the seller." }, { status: 400 });

  if (product.status !== EXPECTED_STATUS[action]) {
    return NextResponse.json({ error: `This product is ${product.status.replace("_", " ").toLowerCase()}, so it cannot be ${action === "reject" ? "rejected" : action + "d"}.` }, { status: 409 });
  }

  if (action === "approve" || action === "restore") {
    if (product.seller?.status !== "ACTIVE") {
      return NextResponse.json({ error: "Activate the seller before making this product live." }, { status: 409 });
    }
    const imageCount = await db.productMedia.count({ where: { productId, type: "IMAGE" } });
    if (imageCount === 0) return NextResponse.json({ error: "This product needs at least one image before it can go live." }, { status: 400 });
  }

  const data =
    action === "approve" || action === "restore"
      ? { status: "ACTIVE" as const, reviewNote: null }
      : action === "archive"
        ? { status: "ARCHIVED" as const }
        : { status: "DRAFT" as const, reviewNote: note ?? null };

  const AUDIT: Record<typeof action, string> = { approve: "PRODUCT_APPROVED", reject: "PRODUCT_SENT_BACK", archive: "PRODUCT_ARCHIVED", restore: "PRODUCT_RESTORED" };
  await db.$transaction([
    db.product.update({ where: { id: productId }, data }),
    db.auditLog.create({ data: { actorId: owner.id, action: AUDIT[action], entity: "Product", entityId: productId, after: { status: data.status, note: note ?? null } } }),
  ]);
  return NextResponse.json({ ok: true, status: data.status });
}
