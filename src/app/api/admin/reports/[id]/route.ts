import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { recomputeProductRating } from "@/lib/reviews";

export const runtime = "nodejs";

const schema = z.object({
  // hide: hide the review, or take the listing off the store (back to draft). dismiss: no action.
  action: z.enum(["hide", "dismiss"]),
  note: z.string().trim().max(500).optional().nullable(),
});

/** Owner decision on a report. Every open report on the same item is closed with it. */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { id } = await context.params;
  const report = await db.contentReport.findUnique({ where: { id }, select: { id: true, status: true, targetType: true, targetId: true } });
  if (!report) return NextResponse.json({ error: "Report not found." }, { status: 404 });
  if (report.status !== "OPEN") return NextResponse.json({ error: "This report is already closed." }, { status: 409 });
  const now = new Date();
  const action = parsed.data.action;

  await db.$transaction(async (tx) => {
    if (action === "hide") {
      if (report.targetType === "REVIEW") {
        const hidden = await tx.review.update({ where: { id: report.targetId }, data: { status: "HIDDEN" }, select: { productId: true } });
        await recomputeProductRating(tx, hidden.productId);
      } else {
        const product = await tx.product.findUnique({ where: { id: report.targetId }, select: { status: true, sellerId: true } });
        if (product?.status === "ACTIVE") {
          await tx.product.update({ where: { id: report.targetId }, data: { status: "DRAFT", reviewNote: parsed.data.note || "Removed after a buyer report. Contact JEEVA for details." } });
          if (product.sellerId) {
            await tx.notification.create({ data: { audience: "SELLER", channel: "IN_APP", type: "LISTING_REMOVED", title: "A listing was taken off the store", body: parsed.data.note || "One of your products was removed after a buyer report.", status: "SENT", sentAt: now, data: { sellerId: product.sellerId, productId: report.targetId } } });
          }
        }
      }
    }
    await tx.contentReport.updateMany({
      where: { targetType: report.targetType, targetId: report.targetId, status: "OPEN" },
      data: { status: action === "hide" ? "ACTIONED" : "DISMISSED", resolutionNote: parsed.data.note || null, resolvedById: owner.id, resolvedAt: now },
    });
    await tx.auditLog.create({ data: { actorId: owner.id, action: action === "hide" ? "CONTENT_REPORT_ACTIONED" : "CONTENT_REPORT_DISMISSED", entity: report.targetType === "REVIEW" ? "Review" : "Product", entityId: report.targetId, after: { reportId: report.id, note: parsed.data.note || null } } });
  });
  return NextResponse.json({ ok: true });
}
