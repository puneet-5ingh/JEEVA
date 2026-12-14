import { NextRequest, NextResponse } from "next/server";
import { queueCustomerWhatsAppNotification } from "@/lib/order-notifications";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireAdminPermission } from "@/lib/admin-guard";
import { reverseAccrualForReturn } from "@/lib/finance/supplier-ledger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  status: z.enum(["APPROVED", "REJECTED", "IN_TRANSIT", "RECEIVED", "COMPLETED"]),
  decisionNote: z.string().trim().max(500).optional(),
  restock: z.boolean().optional(),
});
const transitions: Record<string, string[]> = {
  REQUESTED: ["APPROVED", "REJECTED"],
  APPROVED: ["IN_TRANSIT"],
  IN_TRANSIT: ["RECEIVED"],
  RECEIVED: ["COMPLETED"],
  REJECTED: [],
  COMPLETED: [],
};
function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string; returnId: string }> }) {
  const guard = await requireAdminPermission("returns:manage");
  if (guard.error) return guard.error;
  const owner = guard.actor;
  const origin = request.headers.get("origin");
  const appUrl = process.env.APP_URL;
  if (!origin || !appUrl) return fail("Request origin could not be verified.", 403);
  try {
    if (new URL(origin).origin !== new URL(appUrl).origin) return fail("Cross-origin request rejected.", 403);
  } catch { return fail("Invalid request origin.", 403); }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid return update.", 400);
  const { id, returnId } = await context.params;
  const input = parsed.data;
  if (input.status === "REJECTED" && !input.decisionNote) return fail("A reason is required to reject a return.", 400);
  if (input.status === "COMPLETED" && typeof input.restock !== "boolean") return fail("Choose whether the inspected item is fit to return to sellable stock.", 400);
  if (input.status === "COMPLETED" && input.restock === false && !input.decisionNote) return fail("Add an inspection note when the returned item is not being restocked.", 400);
  try {
    const result = await db.$transaction(async (tx) => {
      const itemReturn = await tx.returnRequest.findFirst({
        where: { id: returnId, orderItem: { orderId: id } },
        include: { orderItem: { include: { order: { select: { id: true, orderNumber: true, email: true, phone: true, userId: true, isDemo: true } } } } },
      });
      if (!itemReturn) throw new Error("RETURN_NOT_FOUND");
      if (itemReturn.orderItem.order.isDemo) throw new Error("DEMO_ORDER");
      if (!transitions[itemReturn.status]?.includes(input.status)) throw new Error("INVALID_TRANSITION");
      // With an active courier reverse pickup, in-transit/received come from courier scans only.
      if ((input.status === "IN_TRANSIT" || input.status === "RECEIVED")) {
        const pickup = await tx.returnPickup.findUnique({ where: { returnRequestId: itemReturn.id }, select: { state: true } });
        if (pickup && !["FAILED", "CANCELLED"].includes(pickup.state)) throw new Error("COURIER_MANAGED");
      }
      const changed = await tx.returnRequest.updateMany({
        where: { id: itemReturn.id, status: itemReturn.status },
        data: { status: input.status, decisionNote: input.decisionNote || null },
      });
      if (changed.count !== 1) throw new Error("RETURN_CHANGED");
      let inventoryRestocked = false;
      if (input.status === "COMPLETED" && input.restock === true) {
        const variantUpdate = await tx.productVariant.updateMany({
          where: { id: itemReturn.orderItem.variantId },
          data: { stock: { increment: itemReturn.quantity } },
        });
        if (variantUpdate.count !== 1) throw new Error("RETURN_VARIANT_NOT_FOUND");
        await tx.inventoryMovement.create({
          data: {
            variantId: itemReturn.orderItem.variantId,
            delta: itemReturn.quantity,
            reason: "RETURN_RESTOCK",
            orderId: id,
            actorId: owner.id,
          },
        });
        inventoryRestocked = true;
      }
      // If the supplier payable was already recorded (return completed after the
      // window), add an immutable reversal so the supplier is not paid for it.
      let supplierReversed = false;
      if (input.status === "COMPLETED") {
        supplierReversed = await reverseAccrualForReturn(tx, { returnId: itemReturn.id, orderItemId: itemReturn.orderItemId, returnedQty: itemReturn.quantity });
      }
      await tx.auditLog.create({
        data: {
          actorId: owner.id, action: "RETURN_REQUEST_UPDATED", entity: "ReturnRequest", entityId: itemReturn.id,
          before: { status: itemReturn.status },
          after: { status: input.status, decisionNote: input.decisionNote || null, inventoryRestocked, restockedQuantity: inventoryRestocked ? itemReturn.quantity : 0, supplierReversed },
          ip: request.headers.get("x-real-ip")?.slice(0, 64) ?? null,
        },
      });
      await tx.notification.create({
        data: {
          audience: "USER", userId: itemReturn.orderItem.order.userId, channel: "EMAIL",
          type: "RETURN_STATUS_UPDATED", title: "Your JEEVA return request has been updated",
          body: `Return for order ${itemReturn.orderItem.order.orderNumber}: ${input.status.replaceAll("_", " ")}.`,
          recipient: itemReturn.orderItem.order.email, status: "PENDING",
          dedupeKey: `return-${itemReturn.id}-${input.status}`,
          data: { orderId: id, orderNumber: itemReturn.orderItem.order.orderNumber, returnId: itemReturn.id, status: input.status },
        },
      });
      await queueCustomerWhatsAppNotification(tx, { userId: itemReturn.orderItem.order.userId, phone: itemReturn.orderItem.order.phone, type: "RETURN_STATUS_UPDATED", title: "Your JEEVA return request has been updated", body: "Return for order " + itemReturn.orderItem.order.orderNumber + ": " + input.status.replaceAll("_", " ") + ".", dedupeKey: "return-" + itemReturn.id + "-" + input.status, data: { orderId: id, orderNumber: itemReturn.orderItem.order.orderNumber, returnId: itemReturn.id, status: input.status } });
      return { returnId: itemReturn.id, previousStatus: itemReturn.status, status: input.status, inventoryRestocked, restockedQuantity: inventoryRestocked ? itemReturn.quantity : 0 };
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    const known: Record<string, { message: string; status: number }> = {
      RETURN_NOT_FOUND: { message: "Return request not found for this order.", status: 404 },
      DEMO_ORDER: { message: "Demo order returns cannot be changed.", status: 409 },
      INVALID_TRANSITION: { message: "This return status transition is not allowed.", status: 409 },
      RETURN_CHANGED: { message: "The return request changed. Refresh and try again.", status: 409 },
      RETURN_VARIANT_NOT_FOUND: { message: "The product variant no longer exists; the return was not completed.", status: 409 },
      COURIER_MANAGED: { message: "A courier reverse pickup is active; this status updates from courier tracking. Use “Sync pickup”.", status: 409 },
    };
    const item = known[reason];
    if (!item) console.error("Admin return update error:", error);
    return fail(item?.message ?? "Unable to update return request.", item?.status ?? 500);
  }
}
