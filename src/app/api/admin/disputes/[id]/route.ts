import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { DISPUTE_STATUS_LABELS, isOpenDispute } from "@/lib/disputes";

export const runtime = "nodejs";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("message"), body: z.string().trim().min(2).max(2000) }),
  z.object({ action: z.literal("review") }),
  z.object({
    action: z.literal("resolve"),
    outcome: z.enum(["RESOLVED_REFUND", "RESOLVED_PARTIAL_REFUND", "RESOLVED_SELLER", "CLOSED"]),
    resolution: z.string().trim().min(5, "Write the decision for the buyer and seller.").max(2000),
    amount: z.string().regex(/^\d+(\.\d{1,2})?$/).optional().nullable(),
  }),
]);

/**
 * Owner actions on a dispute: write in the thread, mark under review, or record the decision.
 * Recording a refund decision does not move money. The refund is created from the order page,
 * which keeps refunds a manual, audited owner action.
 */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const input = parsed.data;
  const { id } = await context.params;

  const dispute = await db.dispute.findUnique({
    where: { id },
    select: { id: true, status: true, userId: true, sellerId: true, orderItemId: true, order: { select: { id: true, orderNumber: true, grandTotal: true, items: { select: { id: true, lineTotal: true } } } } },
  });
  if (!dispute) return NextResponse.json({ error: "Dispute not found." }, { status: 404 });
  if (!isOpenDispute(dispute.status)) return NextResponse.json({ error: "This dispute is already decided." }, { status: 409 });
  const now = new Date();

  if (input.action === "message") {
    await db.disputeMessage.create({ data: { disputeId: dispute.id, authorRole: "ADMIN", authorId: owner.id, body: input.body } });
    return NextResponse.json({ ok: true });
  }
  if (input.action === "review") {
    await db.$transaction([
      db.dispute.update({ where: { id: dispute.id }, data: { status: "UNDER_REVIEW" } }),
      db.auditLog.create({ data: { actorId: owner.id, action: "DISPUTE_UNDER_REVIEW", entity: "Dispute", entityId: dispute.id, before: { status: dispute.status }, after: { status: "UNDER_REVIEW" } } }),
    ]);
    return NextResponse.json({ ok: true, status: "UNDER_REVIEW" });
  }

  // The most a decision can award: the disputed item's line total, or the whole order.
  const item = dispute.orderItemId ? dispute.order.items.find((i) => i.id === dispute.orderItemId) : null;
  const ceiling = Number(item ? item.lineTotal : dispute.order.grandTotal);
  let amount: number | null = null;
  if (input.outcome === "RESOLVED_REFUND") amount = ceiling;
  if (input.outcome === "RESOLVED_PARTIAL_REFUND") {
    amount = input.amount ? Number(input.amount) : NaN;
    if (!(amount > 0) || amount >= ceiling) return NextResponse.json({ error: `Partial refund must be more than ₹0 and less than ₹${ceiling.toFixed(2)}.` }, { status: 400 });
  }

  const label = DISPUTE_STATUS_LABELS[input.outcome];
  const outcome = await db.$transaction(async (tx) => {
    const changed = await tx.dispute.updateMany({
      where: { id: dispute.id, status: dispute.status },
      data: { status: input.outcome, resolution: input.resolution, resolvedAmount: amount === null ? null : amount.toFixed(2), resolvedById: owner.id, resolvedAt: now },
    });
    if (changed.count !== 1) throw new Error("DISPUTE_CHANGED");
    await tx.disputeMessage.create({ data: { disputeId: dispute.id, authorRole: "ADMIN", authorId: owner.id, body: `Decision: ${label}. ${input.resolution}` } });
    await tx.auditLog.create({ data: { actorId: owner.id, action: "DISPUTE_RESOLVED", entity: "Dispute", entityId: dispute.id, before: { status: dispute.status }, after: { status: input.outcome, amount, resolution: input.resolution } } });
    await tx.notification.create({ data: { audience: "USER", userId: dispute.userId, channel: "IN_APP", type: "DISPUTE_RESOLVED", title: "Your problem report was decided", body: `Order ${dispute.order.orderNumber}: ${label}.`, status: "SENT", sentAt: now, data: { disputeId: dispute.id, orderId: dispute.order.id } } });
    if (dispute.sellerId) {
      await tx.notification.create({ data: { audience: "SELLER", channel: "IN_APP", type: "DISPUTE_RESOLVED", title: "A dispute was decided", body: `Order ${dispute.order.orderNumber}: ${label}.`, status: "SENT", sentAt: now, data: { sellerId: dispute.sellerId, disputeId: dispute.id } } });
    }
  }).catch((error: unknown) => {
    if (error instanceof Error && error.message === "DISPUTE_CHANGED") return "changed";
    throw error;
  });
  if (outcome === "changed") return NextResponse.json({ error: "Someone else changed this dispute. Reload and check again." }, { status: 409 });

  const refundNeeded = input.outcome === "RESOLVED_REFUND" || input.outcome === "RESOLVED_PARTIAL_REFUND";
  return NextResponse.json({
    ok: true,
    status: input.outcome,
    refundNeeded,
    orderId: dispute.order.id,
    message: refundNeeded ? `Decision saved. Now create the ₹${amount!.toFixed(2)} refund from the order page.` : "Decision saved.",
  });
}
