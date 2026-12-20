import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { isSameOriginRequest } from "@/lib/request-origin";
import { FULFILMENT_ACTIONS, OPEN_ORDER_STATUSES, STEP_FROM, STEP_TO, requireActiveSeller } from "@/lib/seller-fulfilment";
import { autoShipSellerParcels } from "@/lib/shipping-automation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  action: z.enum(FULFILMENT_ACTIONS),
  reason: z.string().trim().max(300).optional(),
});

class FulfilmentConflict extends Error {}

// Accept, packed and ready move the sub-order one step forward. Cancellation is only a request:
// the store owner decides, and the order itself is never cancelled here.
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const session = await requireActiveSeller();
  if ("error" in session) return session.error;
  const { id } = await context.params;

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid action." }, { status: 400 });
  const { action } = parsed.data;
  const reason = parsed.data.reason ?? "";
  if (action === "request_cancel" && reason.length < 3) {
    return NextResponse.json({ error: "Please write a short reason for the cancellation request." }, { status: 400 });
  }

  const sub = await db.sellerSubOrder.findUnique({
    where: { id },
    select: { sellerId: true, orderId: true, order: { select: { status: true } } },
  });
  if (!sub || sub.sellerId !== session.seller.id) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (!OPEN_ORDER_STATUSES.includes(sub.order.status)) {
    return NextResponse.json({ error: "This order is no longer open for fulfilment." }, { status: 409 });
  }

  const now = new Date();
  try {
    await db.$transaction(async (tx) => {
      let changed: { count: number };
      if (action === "request_cancel") {
        changed = await tx.sellerSubOrder.updateMany({
          where: { id, sellerId: session.seller.id, status: { in: ["NEW", "ACCEPTED"] }, cancellationRequestedAt: null },
          data: { cancellationRequestedAt: now, cancellationReason: reason },
        });
      } else {
        const stamp = action === "accept" ? { acceptedAt: now } : action === "packed" ? { packedAt: now } : { readyAt: now };
        changed = await tx.sellerSubOrder.updateMany({
          where: { id, sellerId: session.seller.id, status: STEP_FROM[action] },
          data: { status: STEP_TO[action], ...stamp },
        });
      }
      if (changed.count === 0) throw new FulfilmentConflict();
      await tx.auditLog.create({
        data: {
          actorId: session.customer.id,
          action: `SELLER_FULFILMENT_${action.toUpperCase()}`,
          entity: "SellerSubOrder",
          entityId: id,
          after: { action, reason: reason || null },
        },
      });
    });
  } catch (error) {
    if (error instanceof FulfilmentConflict) {
      return NextResponse.json({ error: "This order has already moved to another step. Refresh and try again." }, { status: 409 });
    }
    return NextResponse.json({ error: "Could not update this order. Please try again." }, { status: 500 });
  }

  // Ready to ship: book and label this seller's parcels when the owner has switched that on.
  // A courier failure is recorded on the parcel, and must not undo the seller's status change.
  if (action === "ready") {
    try {
      await autoShipSellerParcels(sub.orderId, session.seller.id);
    } catch (error) {
      console.error("Auto-ship after ready-to-ship failed", error);
    }
  }

  return NextResponse.json({
    ok: true,
    message: action === "request_cancel" ? "Cancellation request sent. The store owner will review it." : "Order updated.",
  });
}
