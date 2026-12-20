import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdminPermission } from "@/lib/admin-guard";
import { applyOrderStatusChange, type OrderStatusResult } from "@/lib/order-status-service";
import { resolveFound, resolveShipWithout, resolveWait, WarehouseError } from "@/lib/warehouse/pick-pack";

export const dynamic = "force-dynamic";

function validOrigin(request: NextRequest) {
  const appUrl = process.env.APP_URL;
  const origin = request.headers.get("origin");
  if (!appUrl || !origin) return false;
  try {
    return new URL(origin).origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("wait") }),
  z.object({ action: z.literal("found"), note: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal("ship-without"), note: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("cancel-order"), note: z.string().trim().min(3).max(300) }),
]);

const CANCEL_ERRORS: Record<string, { message: string; status: number }> = {
  REFUND_REQUIRED: { message: "This order is paid. Refund the customer first, then cancel it.", status: 409 },
  INVALID_TRANSITION: { message: "This order can no longer be cancelled from its current status.", status: 409 },
  ORDER_CHANGED: { message: "The order changed while cancelling. Refresh and try again.", status: 409 },
  ORDER_NOT_FOUND: { message: "Order not found.", status: 404 },
};

/**
 * Decisions on a short pick. "wait" and "found" are staff actions. "ship-without" and
 * "cancel-order" move money or stock, so only the owner (SUPER_ADMIN) may do them.
 */
export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const guard = await requireAdminPermission("warehouse:operate");
  if (guard.error) return guard.error;
  if (!validOrigin(request)) return NextResponse.json({ ok: false, error: "Invalid request origin." }, { status: 403 });

  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "Enter a valid decision." }, { status: 400 });
  const input = parsed.data;
  const actor = guard.actor;
  const isOwner = actor.role === "SUPER_ADMIN";

  if ((input.action === "ship-without" || input.action === "cancel-order") && !isOwner) {
    return NextResponse.json({ ok: false, error: "Only the owner can approve this decision." }, { status: 403 });
  }

  try {
    if (input.action === "cancel-order") {
      const exception = await db.pickException.findUnique({
        where: { id },
        select: { orderId: true, status: true, reason: true },
      });
      if (!exception) return NextResponse.json({ ok: false, error: "Missing-item record not found." }, { status: 404 });
      if (exception.status === "RESOLVED") {
        return NextResponse.json({ ok: false, error: "This missing item is already resolved." }, { status: 409 });
      }

      // Cancellation has its own audited path (stock release, coupon release, refund guard).
      let outcome: OrderStatusResult;
      try {
        outcome = await applyOrderStatusChange({
          orderId: exception.orderId,
          nextStatus: "CANCELLED",
          note: `Cancelled after a short pick (${exception.reason.replaceAll("_", " ").toLowerCase()}): ${input.note}`,
          actor: { id: actor.id, isOwner: true },
          ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
          source: "admin",
        });
      } catch (error) {
        const code = error instanceof Error ? error.message : "";
        const mapped = CANCEL_ERRORS[code];
        if (mapped) return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
        throw error;
      }

      await db.pickException.updateMany({
        where: { orderId: exception.orderId, status: { not: "RESOLVED" } },
        data: {
          status: "RESOLVED",
          resolution: "CANCEL_ORDER",
          resolutionNote: input.note,
          resolvedById: actor.id,
          resolvedAt: new Date(),
        },
      });
      return NextResponse.json({
        ok: true,
        message: `Order ${outcome.orderNumber} cancelled and stock restored. Refund the customer if they were charged.`,
        status: "CANCELLED",
      });
    }

    const result = await db.$transaction(
      async (tx) => {
        if (input.action === "wait") {
          const outcome = await resolveWait(tx, { exceptionId: id, actorId: actor.id });
          return { message: "Order is on hold until the item arrives.", status: outcome.status };
        }
        if (input.action === "found") {
          const outcome = await resolveFound(tx, { exceptionId: id, actorId: actor.id, note: input.note?.trim() || null });
          return { message: "Item found. Picking can continue.", status: outcome.status };
        }
        const outcome = await resolveShipWithout(tx, {
          exceptionId: id,
          actorId: actor.id,
          isOwner,
          note: input.note,
        });
        return {
          message: `Approved. Ship the parcel without the missing units. Refund about INR ${outcome.refundDue.toFixed(2)} from the order's refund section.`,
          status: outcome.status,
        };
      },
      { isolationLevel: "Serializable", maxWait: 10000, timeout: 20000 },
    );
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof WarehouseError) {
      return NextResponse.json({ ok: false, error: error.message, code: error.code }, { status: error.status });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2002" || error.code === "P2034")) {
      return NextResponse.json(
        { ok: false, error: "Another update happened at the same time. Refresh and try again." },
        { status: 409 },
      );
    }
    console.error("Short-pick decision failed:", error);
    return NextResponse.json({ ok: false, error: "Unable to save this decision." }, { status: 500 });
  }
}
