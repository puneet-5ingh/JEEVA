import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { applyOrderStatusChange } from "@/lib/order-status-service";
import { OPEN_ORDER_STATUSES } from "@/lib/seller-fulfilment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  action: z.enum(["approve", "decline"]),
  note: z.string().trim().max(300).optional(),
});

// Approve cancels the whole customer order (all sellers' items) through the normal owner status service,
// so stock is restored and the customer is notified. Decline clears the request so the seller can ask again.
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner sign-in required." }, { status: 401 });
  const { id } = await context.params;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose approve or decline." }, { status: 400 });
  const { action } = parsed.data;
  const note = parsed.data.note ?? "";

  const sub = await db.sellerSubOrder.findUnique({
    where: { id },
    select: {
      orderId: true,
      cancelledAt: true,
      cancellationRequestedAt: true,
      cancellationReason: true,
      order: { select: { orderNumber: true, status: true } },
    },
  });
  if (!sub || !sub.cancellationRequestedAt || sub.cancelledAt) {
    return NextResponse.json({ error: "This request is no longer open." }, { status: 409 });
  }

  if (action === "decline") {
    await db.$transaction([
      db.sellerSubOrder.update({
        where: { id },
        data: { cancellationRequestedAt: null, cancellationReason: null },
      }),
      db.auditLog.create({
        data: {
          actorId: owner.id,
          action: "SELLER_CANCELLATION_DECLINED",
          entity: "SellerSubOrder",
          entityId: id,
          before: { reason: sub.cancellationReason },
          after: { note: note || null, orderNumber: sub.order.orderNumber },
        },
      }),
    ]);
    return NextResponse.json({ ok: true, message: "Request declined. The seller can ask again." });
  }

  const alreadyCancelled = sub.order.status === "CANCELLED";
  if (!alreadyCancelled && !OPEN_ORDER_STATUSES.includes(sub.order.status)) {
    return NextResponse.json(
      { error: `This order is already ${sub.order.status.replace(/_/g, " ").toLowerCase()}. Decline the request instead.` },
      { status: 409 },
    );
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
  try {
    if (!alreadyCancelled) {
      await applyOrderStatusChange({
        orderId: sub.orderId,
        nextStatus: "CANCELLED",
        note: `Cancelled after seller request (${sub.cancellationReason ?? "no reason"})${note ? `: ${note}` : ""}`,
        actor: { id: owner.id, isOwner: true },
        ip,
        source: "admin",
      });
    }
    await db.$transaction([
      db.sellerSubOrder.updateMany({
        where: { orderId: sub.orderId, cancelledAt: null },
        data: { status: "CANCELLED", cancelledAt: new Date() },
      }),
      db.auditLog.create({
        data: {
          actorId: owner.id,
          action: "SELLER_CANCELLATION_APPROVED",
          entity: "SellerSubOrder",
          entityId: id,
          after: { orderNumber: sub.order.orderNumber, note: note || null },
        },
      }),
    ]);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The order could not be cancelled.";
    return NextResponse.json({ error: message }, { status: 409 });
  }

  return NextResponse.json({ ok: true, message: `Order ${sub.order.orderNumber} cancelled. Stock restored and customer notified.` });
}
