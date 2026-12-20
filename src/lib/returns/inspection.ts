import type { Prisma } from "@prisma/client";
import { queueCustomerWhatsAppNotification } from "@/lib/order-notifications";
import { reverseAccrualForReturn } from "@/lib/finance/supplier-ledger";
import { defaultWarehouseId, markDamagedReturn, restockVariant } from "@/lib/inventory/stock-engine";

export const INSPECTION_CONDITIONS = ["GOOD", "MIXED", "USED", "DAMAGED", "WRONG_ITEM", "MISSING_PARTS"] as const;
export type InspectionCondition = (typeof INSPECTION_CONDITIONS)[number];

export const INSPECTION_CONDITION_LABELS: Record<InspectionCondition, string> = {
  GOOD: "Good — fit for sale",
  MIXED: "Mixed — some units fit for sale",
  USED: "Used / opened",
  DAMAGED: "Damaged",
  WRONG_ITEM: "Wrong item returned",
  MISSING_PARTS: "Missing parts or accessories",
};

export type InspectionInput = {
  quantity: number;
  restockQty: number;
  damagedQty: number;
  condition: InspectionCondition;
  note: string | null | undefined;
};

/**
 * Pure rules for a return inspection. Every returned unit must be accounted for as
 * either restock (sellable) or damaged, so nothing is restocked by default.
 * Returns an error code, or null when the inspection is valid.
 */
export function validateInspection(input: InspectionInput): string | null {
  const values = [input.quantity, input.restockQty, input.damagedQty];
  if (values.some((n) => !Number.isInteger(n) || n < 0) || input.quantity < 1) return "INVALID_QUANTITY";
  if (input.restockQty + input.damagedQty !== input.quantity) return "QTY_MISMATCH";
  if (input.condition === "GOOD" && input.damagedQty > 0) return "CONDITION_MISMATCH";
  if (input.condition === "DAMAGED" && input.damagedQty === 0) return "CONDITION_MISMATCH";
  const note = (input.note ?? "").trim();
  if ((input.damagedQty > 0 || input.condition !== "GOOD") && !note) return "NOTE_REQUIRED";
  return null;
}

export const INSPECTION_ERRORS: Record<string, { message: string; status: number }> = {
  RETURN_NOT_FOUND: { message: "Return request not found for this order.", status: 404 },
  DEMO_ORDER: { message: "Demo order returns cannot be changed.", status: 409 },
  NOT_RECEIVED: { message: "Inspection is possible only after the return is marked received.", status: 409 },
  ALREADY_INSPECTED: { message: "This return has already been inspected.", status: 409 },
  RETURN_CHANGED: { message: "The return request changed. Refresh and try again.", status: 409 },
  INVALID_QUANTITY: { message: "Quantities must be whole numbers, zero or more, with at least one unit returned.", status: 400 },
  QTY_MISMATCH: { message: "Restock and damaged quantities must add up to the returned quantity.", status: 400 },
  CONDITION_MISMATCH: { message: "The condition does not match the damaged quantity. Check the inspection.", status: 400 },
  NOTE_REQUIRED: { message: "Add an inspection note when any unit is damaged or the item is not in good condition.", status: 400 },
};

/**
 * Records the inspection, moves returned units to sellable or damaged stock, and
 * completes the return. Runs inside the caller's Serializable transaction. A return
 * can be inspected only once (unique inspection row + status guard).
 */
export async function recordReturnInspection(
  tx: Prisma.TransactionClient,
  input: {
    returnId: string;
    orderId: string;
    restockQty: number;
    damagedQty: number;
    condition: InspectionCondition;
    note: string | null;
    actorId: string;
    ip: string | null;
  },
) {
  const itemReturn = await tx.returnRequest.findFirst({
    where: { id: input.returnId, orderItem: { orderId: input.orderId } },
    include: {
      inspection: { select: { id: true } },
      orderItem: { include: { order: { select: { id: true, orderNumber: true, email: true, phone: true, userId: true, isDemo: true } } } },
    },
  });
  if (!itemReturn) throw new Error("RETURN_NOT_FOUND");
  const order = itemReturn.orderItem.order;
  if (order.isDemo) throw new Error("DEMO_ORDER");
  if (itemReturn.status !== "RECEIVED") throw new Error("NOT_RECEIVED");
  if (itemReturn.inspection) throw new Error("ALREADY_INSPECTED");

  const problem = validateInspection({
    quantity: itemReturn.quantity,
    restockQty: input.restockQty,
    damagedQty: input.damagedQty,
    condition: input.condition,
    note: input.note,
  });
  if (problem) throw new Error(problem);

  const inspection = await tx.returnInspection.create({
    data: {
      returnRequestId: itemReturn.id,
      quantity: itemReturn.quantity,
      restockQty: input.restockQty,
      damagedQty: input.damagedQty,
      condition: input.condition,
      note: input.note,
      inspectedById: input.actorId,
    },
  });

  const changed = await tx.returnRequest.updateMany({
    where: { id: itemReturn.id, status: "RECEIVED" },
    data: { status: "COMPLETED", ...(input.note ? { decisionNote: input.note } : {}) },
  });
  if (changed.count !== 1) throw new Error("RETURN_CHANGED");

  const variantId = itemReturn.orderItem.variantId;
  const warehouseId = await defaultWarehouseId(tx);
  if (input.restockQty > 0) {
    await restockVariant(tx, {
      variantId,
      warehouseId,
      quantity: input.restockQty,
      type: "RETURN_RESTOCKED",
      referenceType: "RETURN",
      reference: itemReturn.id,
      reason: "Return restocked after inspection",
      idempotencyKey: `return-restock:${itemReturn.id}`,
      actorId: input.actorId,
    });
  }
  if (input.damagedQty > 0) {
    await markDamagedReturn(tx, {
      variantId,
      warehouseId,
      quantity: input.damagedQty,
      referenceType: "RETURN",
      reference: itemReturn.id,
      reason: `Return failed inspection: ${INSPECTION_CONDITION_LABELS[input.condition]}`,
      idempotencyKey: `return-damaged:${itemReturn.id}`,
      actorId: input.actorId,
    });
  }

  // The sale was refunded to the customer, so any supplier payable for it is reversed.
  const supplierReversed = await reverseAccrualForReturn(tx, {
    returnId: itemReturn.id,
    orderItemId: itemReturn.orderItemId,
    returnedQty: itemReturn.quantity,
  });

  await tx.auditLog.create({
    data: {
      actorId: input.actorId,
      action: "RETURN_INSPECTED",
      entity: "ReturnRequest",
      entityId: itemReturn.id,
      before: { status: "RECEIVED" },
      after: {
        status: "COMPLETED",
        inspectionId: inspection.id,
        condition: input.condition,
        restockQty: input.restockQty,
        damagedQty: input.damagedQty,
        supplierReversed,
      },
      ip: input.ip,
    },
  });

  const title = "Your JEEVA return request has been updated";
  const body = `Return for order ${order.orderNumber}: completed.`;
  const dedupeKey = `return-${itemReturn.id}-COMPLETED`;
  const data = { orderId: input.orderId, orderNumber: order.orderNumber, returnId: itemReturn.id, status: "COMPLETED" };
  await tx.notification.create({
    data: {
      audience: "USER", userId: order.userId, channel: "EMAIL", type: "RETURN_STATUS_UPDATED", title, body,
      recipient: order.email, status: "PENDING", dedupeKey, data,
    },
  });
  await queueCustomerWhatsAppNotification(tx, {
    userId: order.userId, phone: order.phone, type: "RETURN_STATUS_UPDATED", title, body, dedupeKey, data,
  });

  return {
    returnId: itemReturn.id,
    inspectionId: inspection.id,
    restockedQuantity: input.restockQty,
    damagedQuantity: input.damagedQty,
    supplierReversed,
  };
}
