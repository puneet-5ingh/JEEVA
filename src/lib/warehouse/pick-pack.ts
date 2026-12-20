import type { OrderStatus, Prisma } from "@prisma/client";
import { queueOwnerOrderAlert } from "@/lib/order-notifications";

/**
 * Warehouse work on one parcel (Shipment): start picking, scan each unit by SKU,
 * report short picks, verify, then pack. Packing the last parcel of an order moves
 * the order to PACKING (ready for courier pickup).
 *
 * This module never changes stock: stock moves when the courier collects the parcel.
 * Every rule is enforced here, on the server.
 */

export class WarehouseError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 409,
  ) {
    super(message);
  }
}

export const SHORT_REASONS = ["OUT_OF_STOCK", "DAMAGED", "NOT_FOUND", "OTHER"] as const;
export type ShortReason = (typeof SHORT_REASONS)[number];

const WORKABLE_ORDER_STATUSES: ReadonlySet<string> = new Set(["CONFIRMED", "PROCESSING", "PACKING"]);
const EXCEPTION_ORDER_STATUSES: ReadonlySet<string> = new Set(["EXCEPTION", "ON_HOLD"]);
const OPEN_EXCEPTION_STATUSES: ExceptionStatus[] = ["OPEN", "WAITING_STOCK"];
type ExceptionStatus = "OPEN" | "WAITING_STOCK";

export const PACK_LIMITS = {
  weightGrams: { min: 1, max: 50000 },
  lengthCm: { min: 1, max: 200 },
  breadthCm: { min: 1, max: 200 },
  heightCm: { min: 1, max: 200 },
} as const;

export type PackDimensions = {
  weightGrams: number;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
};

type LoadOptions = { allowExceptionOrder?: boolean };

async function loadParcel(tx: Prisma.TransactionClient, shipmentId: string, options: LoadOptions = {}) {
  const shipment = await tx.shipment.findUnique({
    where: { id: shipmentId },
    select: {
      id: true,
      status: true,
      bookingState: true,
      trackingNumber: true,
      order: { select: { id: true, status: true, isDemo: true, orderNumber: true } },
      items: {
        select: {
          id: true,
          quantity: true,
          orderItem: { select: { skuSnapshot: true, titleSnapshot: true } },
        },
      },
      pick: {
        select: {
          id: true,
          status: true,
          lines: {
            select: { id: true, shipmentItemId: true, expectedQty: true, pickedQty: true, shortQty: true },
          },
        },
      },
      pickExceptions: { select: { id: true, status: true, shortQty: true, pickLineId: true } },
    },
  });

  if (!shipment) throw new WarehouseError("PARCEL_NOT_FOUND", "Parcel not found.", 404);
  if (shipment.order.isDemo) throw new WarehouseError("DEMO_ORDER", "Demo orders cannot be processed.");
  if (shipment.status !== "CREATED") {
    throw new WarehouseError("PARCEL_NOT_PENDING", "This parcel has already left the warehouse or was cancelled.");
  }

  const status = shipment.order.status;
  const allowed =
    WORKABLE_ORDER_STATUSES.has(status) ||
    (options.allowExceptionOrder === true && EXCEPTION_ORDER_STATUSES.has(status));
  if (!allowed && status === "EXCEPTION") {
    throw new WarehouseError("ORDER_ON_EXCEPTION", "This order has a missing item. Resolve it in the decision panel first.");
  }
  if (!allowed && status === "ON_HOLD") {
    throw new WarehouseError("ORDER_ON_HOLD", "This order is on hold while a missing item arrives. Mark it found to continue.");
  }
  if (!allowed) {
    throw new WarehouseError(
      "ORDER_NOT_WORKABLE",
      `Order is ${status.replaceAll("_", " ").toLowerCase()}. Warehouse work is blocked until it is confirmed or released.`,
    );
  }
  return shipment;
}

/**
 * Move an order between statuses as a system step (not a manual admin choice).
 * Conditional on the current status, so it is safe when two events race.
 */
async function moveOrder(
  tx: Prisma.TransactionClient,
  input: { orderId: string; from: OrderStatus[]; to: OrderStatus; note: string; actorId: string | null },
): Promise<boolean> {
  const changed = await tx.order.updateMany({
    where: { id: input.orderId, status: { in: input.from } },
    data: { status: input.to },
  });
  if (changed.count !== 1) return false;
  await tx.orderStatusHistory.create({
    data: { orderId: input.orderId, status: input.to, note: input.note, actorId: input.actorId, source: "warehouse" },
  });
  return true;
}

function findLine<T extends { shipmentItemId: string; expectedQty: number; pickedQty: number; shortQty: number }>(
  lines: T[],
  itemSku: Map<string, string>,
  code: string,
  needsRemaining: boolean,
) {
  const matching = lines.filter((line) => itemSku.get(line.shipmentItemId) === code);
  if (matching.length === 0) throw new WarehouseError("SKU_NOT_IN_PARCEL", `SKU ${code} is not in this parcel.`, 422);
  const line = matching.find((candidate) => candidate.expectedQty - candidate.shortQty - candidate.pickedQty > 0);
  if (!line && needsRemaining) {
    throw new WarehouseError("ALREADY_COMPLETE", `All units of ${code} in this parcel are already picked or reported missing.`);
  }
  return line ?? matching[0]!;
}

/** Start picking. Creates the pick sheet on first use and moves a confirmed order to PROCESSING. Safe to repeat. */
export async function startPick(tx: Prisma.TransactionClient, input: { shipmentId: string; actorId: string }) {
  const parcel = await loadParcel(tx, input.shipmentId);

  if (!parcel.pick) {
    await tx.shipmentPick.create({
      data: {
        shipmentId: parcel.id,
        status: "PICKING",
        pickingStartedAt: new Date(),
        pickingById: input.actorId,
        lines: {
          create: parcel.items.map((item) => ({ shipmentItemId: item.id, expectedQty: item.quantity })),
        },
      },
    });
  } else if (parcel.pick.status === "PENDING") {
    await tx.shipmentPick.updateMany({
      where: { id: parcel.pick.id, status: "PENDING" },
      data: { status: "PICKING", pickingStartedAt: new Date(), pickingById: input.actorId },
    });
  }

  await moveOrder(tx, {
    orderId: parcel.order.id,
    from: ["CONFIRMED"],
    to: "PROCESSING",
    note: "Picking started.",
    actorId: input.actorId,
  });
  const fresh = await tx.shipmentPick.findFirst({ where: { shipmentId: parcel.id }, select: { status: true } });
  return { status: fresh?.status ?? "PICKING" };
}

/** Scan one unit. Picks exactly one unit of the matching SKU, never more than ordered or reported missing. */
export async function scanUnit(tx: Prisma.TransactionClient, input: { shipmentId: string; sku: string }) {
  // Other items keep moving while one item is missing, so exception orders are allowed here.
  const parcel = await loadParcel(tx, input.shipmentId, { allowExceptionOrder: true });
  if (!parcel.pick || parcel.pick.status !== "PICKING") {
    throw new WarehouseError("NOT_PICKING", "Start picking this parcel before scanning.");
  }

  const code = input.sku.trim().toUpperCase();
  const skuByItem = new Map(parcel.items.map((item) => [item.id, item.orderItem.skuSnapshot.trim().toUpperCase()]));
  const line = findLine(parcel.pick.lines, skuByItem, code, true);
  const remaining = line.expectedQty - line.shortQty - line.pickedQty;
  if (remaining <= 0) throw new WarehouseError("ALREADY_COMPLETE", `All units of ${code} are already accounted for.`);

  // Conditional increment: a concurrent scan cannot push pickedQty past what is still due.
  const updated = await tx.shipmentPickLine.updateMany({
    where: { id: line.id, pickedQty: line.pickedQty },
    data: { pickedQty: { increment: 1 }, lastScannedAt: new Date() },
  });
  if (updated.count !== 1) {
    throw new WarehouseError("SCAN_CONFLICT", "Another scan just changed this item. Refresh and scan again.");
  }

  const title = parcel.items.find((item) => item.id === line.shipmentItemId)?.orderItem.titleSnapshot ?? code;
  return { sku: code, title, pickedQty: line.pickedQty + 1, expectedQty: line.expectedQty };
}

/** Report units that cannot be found. The order goes to EXCEPTION until the owner or staff decides. */
export async function reportShort(
  tx: Prisma.TransactionClient,
  input: { shipmentId: string; sku: string; qty: number; reason: ShortReason; note: string | null; actorId: string },
) {
  const parcel = await loadParcel(tx, input.shipmentId, { allowExceptionOrder: true });
  if (!parcel.pick || parcel.pick.status !== "PICKING") {
    throw new WarehouseError("NOT_PICKING", "Start picking this parcel before reporting a missing item.");
  }

  const code = input.sku.trim().toUpperCase();
  const skuByItem = new Map(parcel.items.map((item) => [item.id, item.orderItem.skuSnapshot.trim().toUpperCase()]));
  const line = findLine(parcel.pick.lines, skuByItem, code, true);
  const remaining = line.expectedQty - line.shortQty - line.pickedQty;
  if (remaining <= 0) throw new WarehouseError("ALREADY_COMPLETE", `All units of ${code} are already accounted for.`);
  if (input.qty > remaining) {
    throw new WarehouseError("QTY_TOO_HIGH", `Only ${remaining} unit(s) of ${code} are still to pick.`, 422);
  }

  const updated = await tx.shipmentPickLine.updateMany({
    where: { id: line.id, shortQty: line.shortQty },
    data: { shortQty: { increment: input.qty } },
  });
  if (updated.count !== 1) throw new WarehouseError("SCAN_CONFLICT", "Another update changed this item. Refresh and try again.");

  const exception = await tx.pickException.create({
    data: {
      shipmentId: parcel.id,
      pickLineId: line.id,
      orderId: parcel.order.id,
      shortQty: input.qty,
      reason: input.reason,
      note: input.note,
      reportedById: input.actorId,
    },
    select: { id: true },
  });

  await moveOrder(tx, {
    orderId: parcel.order.id,
    from: ["CONFIRMED", "PROCESSING", "PACKING", "ON_HOLD"],
    to: "EXCEPTION",
    note: `Short pick: ${input.qty} unit(s) of ${code} could not be found (${input.reason.replaceAll("_", " ").toLowerCase()}).`,
    actorId: input.actorId,
  });

  await queueOwnerOrderAlert(tx, {
    type: "WAREHOUSE_SHORT_PICK",
    title: "Short pick: decision needed",
    body: `Order ${parcel.order.orderNumber}: ${input.qty} unit(s) of ${code} missing. Choose how to resolve it in Warehouse.`,
    dedupeKey: `short-pick-${exception.id}`,
    data: { orderId: parcel.order.id, shipmentId: parcel.id, exceptionId: exception.id },
  });

  return { exceptionId: exception.id, shortQty: input.qty, sku: code };
}

/** Finish picking only when every line is verified and no short pick is open. */
export async function completePick(tx: Prisma.TransactionClient, input: { shipmentId: string; actorId: string }) {
  const parcel = await loadParcel(tx, input.shipmentId);
  if (!parcel.pick || parcel.pick.status !== "PICKING") {
    throw new WarehouseError("NOT_PICKING", "Start picking this parcel first.");
  }
  if (parcel.pickExceptions.some((exception) => OPEN_EXCEPTION_STATUSES.includes(exception.status as ExceptionStatus))) {
    throw new WarehouseError("OPEN_EXCEPTION", "Resolve the missing item first, then finish picking.");
  }

  const short = parcel.pick.lines.filter((line) => line.pickedQty < line.expectedQty);
  if (short.length > 0) {
    const missing = short.reduce((sum, line) => sum + (line.expectedQty - line.pickedQty), 0);
    throw new WarehouseError("PICK_INCOMPLETE", `${missing} unit(s) still need to be scanned. Verify every item, or report what is missing.`);
  }

  const changed = await tx.shipmentPick.updateMany({
    where: { id: parcel.pick.id, status: "PICKING" },
    data: { status: "PICKED", pickedAt: new Date(), pickedById: input.actorId },
  });
  if (changed.count !== 1) throw new WarehouseError("PICK_CHANGED", "Picking state changed. Refresh and try again.");
  return { status: "PICKED" as const };
}

function validDimension(value: number, limits: { min: number; max: number }) {
  return Number.isInteger(value) && value >= limits.min && value <= limits.max;
}

/** Pack a verified parcel. When every parcel of the order is packed, the order moves to PACKING. */
export async function packParcel(
  tx: Prisma.TransactionClient,
  input: { shipmentId: string; actorId: string; dims: PackDimensions; note: string | null },
) {
  const { dims } = input;
  if (
    !validDimension(dims.weightGrams, PACK_LIMITS.weightGrams) ||
    !validDimension(dims.lengthCm, PACK_LIMITS.lengthCm) ||
    !validDimension(dims.breadthCm, PACK_LIMITS.breadthCm) ||
    !validDimension(dims.heightCm, PACK_LIMITS.heightCm)
  ) {
    throw new WarehouseError("INVALID_DIMENSIONS", "Enter a valid weight and dimensions for the package.", 422);
  }

  const parcel = await loadParcel(tx, input.shipmentId);
  if (!parcel.pick || parcel.pick.status !== "PICKED") {
    throw new WarehouseError("INVALID_STEP", "Finish picking and verification before packing.");
  }
  if (parcel.pickExceptions.some((exception) => OPEN_EXCEPTION_STATUSES.includes(exception.status as ExceptionStatus))) {
    throw new WarehouseError("OPEN_EXCEPTION", "Resolve the missing item before packing.");
  }

  // Dimensions drive the courier rate and label. Changing them after booking would mismatch the courier.
  if (parcel.bookingState || parcel.trackingNumber) {
    throw new WarehouseError(
      "ALREADY_BOOKED",
      "Courier is already booked for this parcel, so its package details can no longer change.",
    );
  }

  const changed = await tx.shipmentPick.updateMany({
    where: { id: parcel.pick.id, status: "PICKED" },
    data: { status: "PACKED", packedAt: new Date(), packedById: input.actorId, packNote: input.note },
  });
  if (changed.count !== 1) throw new WarehouseError("PICK_CHANGED", "Packing state changed. Refresh and try again.");

  await tx.shipment.update({
    where: { id: parcel.id },
    data: {
      weightGrams: dims.weightGrams,
      lengthCm: dims.lengthCm,
      breadthCm: dims.breadthCm,
      heightCm: dims.heightCm,
    },
  });

  // Every active parcel of this order is packed: the order is ready for courier pickup.
  const siblings = await tx.shipment.findMany({
    where: { orderId: parcel.order.id, status: "CREATED" },
    select: { pick: { select: { status: true } } },
  });
  const allPacked = siblings.every((sibling) => sibling.pick?.status === "PACKED");
  if (allPacked) {
    await moveOrder(tx, {
      orderId: parcel.order.id,
      from: ["PROCESSING"],
      to: "PACKING",
      note: "All parcels packed. Ready for courier pickup.",
      actorId: input.actorId,
    });
  }

  return { status: "PACKED" as const, orderReadyForPickup: allPacked };
}

// ---------------------------------------------------------------------------
// Short-pick resolution
// ---------------------------------------------------------------------------

async function loadOpenException(tx: Prisma.TransactionClient, exceptionId: string) {
  const exception = await tx.pickException.findUnique({
    where: { id: exceptionId },
    select: { id: true, status: true, shortQty: true, reason: true, shipmentId: true, pickLineId: true, orderId: true },
  });
  if (!exception) throw new WarehouseError("EXCEPTION_NOT_FOUND", "Missing-item record not found.", 404);
  if (exception.status === "RESOLVED") throw new WarehouseError("EXCEPTION_RESOLVED", "This missing item is already resolved.");
  return exception;
}

/** Staff: the item is not here yet. The order is put ON_HOLD until stock arrives. */
export async function resolveWait(tx: Prisma.TransactionClient, input: { exceptionId: string; actorId: string }) {
  const exception = await loadOpenException(tx, input.exceptionId);
  await loadParcel(tx, exception.shipmentId, { allowExceptionOrder: true });

  const changed = await tx.pickException.updateMany({
    where: { id: exception.id, status: "OPEN" },
    data: { status: "WAITING_STOCK" },
  });
  if (changed.count !== 1) throw new WarehouseError("ALREADY_WAITING", "This missing item is already waiting for stock.");

  await moveOrder(tx, {
    orderId: exception.orderId,
    from: ["EXCEPTION"],
    to: "ON_HOLD",
    note: "Waiting for stock for a short-picked item. Order is on hold.",
    actorId: input.actorId,
  });
  return { status: "WAITING_STOCK" as const };
}

/** Staff: the missing units were found. Picking resumes. */
export async function resolveFound(tx: Prisma.TransactionClient, input: { exceptionId: string; actorId: string; note: string | null }) {
  const exception = await loadOpenException(tx, input.exceptionId);
  await loadParcel(tx, exception.shipmentId, { allowExceptionOrder: true });

  const line = await tx.shipmentPickLine.updateMany({
    where: { id: exception.pickLineId, shortQty: { gte: exception.shortQty } },
    data: { shortQty: { decrement: exception.shortQty } },
  });
  if (line.count !== 1) throw new WarehouseError("SCAN_CONFLICT", "Item counts changed. Refresh and try again.");

  const resolved = await tx.pickException.updateMany({
    where: { id: exception.id, status: { in: OPEN_EXCEPTION_STATUSES as ("OPEN" | "WAITING_STOCK")[] } },
    data: {
      status: "RESOLVED",
      resolution: "FOUND",
      resolutionNote: input.note,
      resolvedById: input.actorId,
      resolvedAt: new Date(),
    },
  });
  if (resolved.count !== 1) throw new WarehouseError("EXCEPTION_RESOLVED", "This missing item was already resolved.");

  const stillOpen = await tx.pickException.count({
    where: { orderId: exception.orderId, status: { in: OPEN_EXCEPTION_STATUSES as ("OPEN" | "WAITING_STOCK")[] } },
  });
  if (stillOpen === 0) {
    await moveOrder(tx, {
      orderId: exception.orderId,
      from: ["EXCEPTION", "ON_HOLD"],
      to: "PROCESSING",
      note: "Missing item found. Picking resumes.",
      actorId: input.actorId,
    });
  }
  return { status: "RESOLVED" as const, resolution: "FOUND" as const };
}

/**
 * Owner only: ship the parcel without the missing units. The line is shortened to what
 * was picked, and the owner is told how much to refund (the refund itself is issued
 * through the existing refund workflow, never automatically here).
 */
export async function resolveShipWithout(
  tx: Prisma.TransactionClient,
  input: { exceptionId: string; actorId: string; isOwner: boolean; note: string | null },
) {
  if (!input.isOwner) throw new WarehouseError("OWNER_ONLY", "Only the owner can approve shipping without a missing item.", 403);

  const exception = await loadOpenException(tx, input.exceptionId);
  const parcel = await loadParcel(tx, exception.shipmentId, { allowExceptionOrder: true });

  const line = await tx.shipmentPickLine.findUnique({
    where: { id: exception.pickLineId },
    select: {
      id: true,
      shipmentItemId: true,
      expectedQty: true,
      pickedQty: true,
      shortQty: true,
      shipmentItem: {
        select: {
          orderItem: { select: { skuSnapshot: true, lineTotal: true, quantity: true } },
        },
      },
    },
  });
  if (!line) throw new WarehouseError("LINE_NOT_FOUND", "Pick line not found.", 404);
  if (line.shortQty !== exception.shortQty) {
    throw new WarehouseError("OTHER_SHORTAGE", "This item has other missing units. Resolve them first.");
  }
  if (line.pickedQty !== line.expectedQty - line.shortQty) {
    throw new WarehouseError("PICK_INCOMPLETE", "Pick every available unit of this item before shipping without the missing units.");
  }
  if (line.pickedQty < 1) {
    throw new WarehouseError("NOTHING_PICKED", "None of this item was picked. Wait for stock, or cancel the order.");
  }

  const newQty = line.pickedQty;
  const lineUpdate = await tx.shipmentPickLine.updateMany({
    where: { id: line.id, shortQty: exception.shortQty },
    data: { expectedQty: newQty, shortQty: 0 },
  });
  if (lineUpdate.count !== 1) throw new WarehouseError("SCAN_CONFLICT", "Item counts changed. Refresh and try again.");
  await tx.shipmentItem.update({ where: { id: line.shipmentItemId }, data: { quantity: newQty } });

  const resolved = await tx.pickException.updateMany({
    where: { id: exception.id, status: { in: OPEN_EXCEPTION_STATUSES as ("OPEN" | "WAITING_STOCK")[] } },
    data: {
      status: "RESOLVED",
      resolution: "SHIP_WITHOUT_ITEM",
      resolutionNote: input.note,
      resolvedById: input.actorId,
      resolvedAt: new Date(),
    },
  });
  if (resolved.count !== 1) throw new WarehouseError("EXCEPTION_RESOLVED", "This missing item was already resolved.");

  const orderItem = line.shipmentItem.orderItem;
  const unitValue = Number(orderItem.lineTotal) / orderItem.quantity;
  const refundDue = Math.round(unitValue * exception.shortQty * 100) / 100;

  const stillOpen = await tx.pickException.count({
    where: { orderId: exception.orderId, status: { in: OPEN_EXCEPTION_STATUSES as ("OPEN" | "WAITING_STOCK")[] } },
  });
  if (stillOpen === 0) {
    await moveOrder(tx, {
      orderId: exception.orderId,
      from: ["EXCEPTION", "ON_HOLD"],
      to: "PROCESSING",
      note: `Shipping without ${exception.shortQty} unit(s) of ${orderItem.skuSnapshot}. Owner approved.`,
      actorId: input.actorId,
    });
  }

  await queueOwnerOrderAlert(tx, {
    type: "PICK_REFUND_DUE",
    title: "Refund due for an item not shipped",
    body: `Order ${parcel.order.orderNumber}: ${exception.shortQty} unit(s) of ${orderItem.skuSnapshot} were not shipped. Refund about INR ${refundDue.toFixed(2)} from the order's refund section.`,
    dedupeKey: `pick-refund-${exception.id}`,
    data: { orderId: exception.orderId, exceptionId: exception.id },
  });

  return { status: "RESOLVED" as const, resolution: "SHIP_WITHOUT_ITEM" as const, refundDue, expectedQty: newQty };
}
