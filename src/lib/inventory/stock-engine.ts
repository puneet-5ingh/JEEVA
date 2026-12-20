// Transactional stock engine. Every function must run inside a Prisma interactive
// transaction (`db.$transaction(async (tx) => ...)`) and takes that `tx`.
//
// Lifecycle of sellable stock:
//   checkout (online) or placement (COD) -> reserveStock      (available goes down, on-hand does not)
//   payment failed / cancelled / expired  -> releaseReservations (available comes back)
//   parcel handed to courier             -> consumeForShipment (on-hand and reserved go down)
//   cancelled or returned after QC        -> restockVariant      (on-hand goes up)
//   owner or staff change                 -> adjustOnHand        (reason required)
//
// Invariants:
//  - available = onHand - reserved - damaged, never negative (CHECK in the database).
//  - ProductVariant.stock = sum of available across warehouses (storefront value).
//  - Every on-hand change writes an append-only InventoryLedgerEntry with an idempotency key.
//  - Holds live in StockReservation; they do not change on-hand, so they are not in the ledger.
//  - Every mutation is a conditional UPDATE, so two buyers cannot take the same unit.
import type { Prisma } from "@prisma/client";

export type StockTx = Prisma.TransactionClient;
export type StockLine = { variantId: string; quantity: number };

function assertPositiveInt(value: number, field: string) {
  if (!Number.isInteger(value) || value <= 0) throw new Error(`INVALID_QUANTITY:${field}`);
}

function assertNonZeroInt(value: number, field: string) {
  if (!Number.isInteger(value) || value === 0) throw new Error(`INVALID_QUANTITY:${field}`);
}

async function writeLedger(
  tx: StockTx,
  entry: {
    warehouseId: string;
    variantId: string;
    type: "OPENING_BALANCE" | "ORDER_DISPATCHED" | "CUSTOMER_RETURN_RECEIVED" | "RETURN_RESTOCKED" | "ORDER_RESERVATION_RELEASED" | "PURCHASE_RECEIVED" | "MANUAL_INCREASE" | "MANUAL_DECREASE" | "STOCK_CORRECTION" | "STOCK_LOST" | "STOCK_DAMAGED" | "RETURN_DAMAGED";
    delta: number;
    previousOnHand: number;
    newOnHand: number;
    referenceType?: string;
    reference?: string;
    reason?: string;
    idempotencyKey: string;
    actorId?: string;
  },
) {
  await tx.inventoryLedgerEntry.create({
    data: {
      warehouseId: entry.warehouseId,
      variantId: entry.variantId,
      type: entry.type,
      delta: entry.delta,
      previousOnHand: entry.previousOnHand,
      newOnHand: entry.newOnHand,
      referenceType: entry.referenceType ?? null,
      reference: entry.reference ?? null,
      reason: entry.reason ?? null,
      idempotencyKey: entry.idempotencyKey,
      actorId: entry.actorId ?? null,
    },
  });
}

async function alreadyLedgered(tx: StockTx, key: string) {
  const found = await tx.inventoryLedgerEntry.findUnique({ where: { idempotencyKey: key }, select: { id: true } });
  return Boolean(found);
}

// The warehouse that serves storefront orders. Exactly one is the default (partial unique index).
export async function defaultWarehouseId(tx: StockTx): Promise<string> {
  const warehouse = await tx.warehouse.findFirst({ where: { isDefault: true, isActive: true }, select: { id: true } });
  if (!warehouse) throw new Error("NO_DEFAULT_WAREHOUSE");
  return warehouse.id;
}

// Creates the per-warehouse row for a variant on first use. Starts at zero.
export async function ensureStockRow(tx: StockTx, variantId: string, warehouseId: string) {
  await tx.variantWarehouseStock.upsert({
    where: { variantId_warehouseId: { variantId, warehouseId } },
    create: { variantId, warehouseId, onHand: 0, reserved: 0, damaged: 0, incoming: 0, reorderLevel: 0, safetyStock: 0 },
    update: {},
  });
}

export async function hasStockHolds(tx: StockTx, orderId: string) {
  const count = await tx.stockReservation.count({ where: { orderId } });
  return count > 0;
}

// Read-only pre-check. The conditional UPDATE in reserveStock is the real guard.
export async function canReserve(tx: StockTx, warehouseId: string, lines: StockLine[]) {
  for (const line of lines) {
    const row = await tx.variantWarehouseStock.findUnique({
      where: { variantId_warehouseId: { variantId: line.variantId, warehouseId } },
      select: { onHand: true, reserved: true, damaged: true },
    });
    if (!row || row.onHand - row.reserved - row.damaged < line.quantity) return false;
  }
  return true;
}

// Places holds on sellable stock for an order. Throws INSUFFICIENT_STOCK and the caller's
// transaction rolls back, so partial holds never survive. Retries with the same key are no-ops.
export async function reserveStock(
  tx: StockTx,
  input: {
    orderId: string;
    warehouseId: string;
    lines: StockLine[];
    expiresAt: Date | null;
    idempotencyKey: string;
  },
) {
  let reserved = 0;
  let skipped = 0;
  for (const line of input.lines) {
    assertPositiveInt(line.quantity, "quantity");
    const key = `${input.idempotencyKey}:${line.variantId}`;
    const existing = await tx.stockReservation.findUnique({ where: { idempotencyKey: key }, select: { id: true } });
    if (existing) {
      skipped += 1;
      continue;
    }

    const affected = await tx.$executeRaw`
      UPDATE "VariantWarehouseStock"
      SET "reserved" = "reserved" + ${line.quantity},
          "version" = "version" + 1,
          "updatedAt" = CURRENT_TIMESTAMP
      WHERE "variantId" = ${line.variantId}
        AND "warehouseId" = ${input.warehouseId}
        AND ("onHand" - "reserved" - "damaged") >= ${line.quantity}`;
    if (affected !== 1) throw new Error("INSUFFICIENT_STOCK");

    const total = await tx.productVariant.updateMany({
      where: { id: line.variantId, stock: { gte: line.quantity } },
      data: { stock: { decrement: line.quantity } },
    });
    if (total.count !== 1) throw new Error("INSUFFICIENT_STOCK");

    await tx.stockReservation.create({
      data: {
        orderId: input.orderId,
        variantId: line.variantId,
        warehouseId: input.warehouseId,
        quantity: line.quantity,
        status: "ACTIVE",
        expiresAt: input.expiresAt,
        idempotencyKey: key,
      },
    });
    reserved += 1;
  }
  return { reserved, skipped };
}

// Releases every ACTIVE hold of an order. A repeat call finds nothing to release.
export async function releaseReservations(tx: StockTx, input: { orderId: string }) {
  const active = await tx.stockReservation.findMany({
    where: { orderId: input.orderId, status: "ACTIVE" },
    select: { id: true, variantId: true, warehouseId: true, quantity: true },
  });
  let released = 0;
  for (const hold of active) {
    const claimed = await tx.stockReservation.updateMany({
      where: { id: hold.id, status: "ACTIVE", quantity: hold.quantity },
      data: { status: "RELEASED" },
    });
    if (claimed.count !== 1) continue;

    const affected = await tx.$executeRaw`
      UPDATE "VariantWarehouseStock"
      SET "reserved" = "reserved" - ${hold.quantity},
          "version" = "version" + 1,
          "updatedAt" = CURRENT_TIMESTAMP
      WHERE "variantId" = ${hold.variantId}
        AND "warehouseId" = ${hold.warehouseId}
        AND "reserved" >= ${hold.quantity}`;
    if (affected !== 1) throw new Error("RESERVATION_OUT_OF_SYNC");

    await tx.productVariant.update({
      where: { id: hold.variantId },
      data: { stock: { increment: hold.quantity } },
    });
    released += 1;
  }
  return { released };
}

// A parcel was handed to the courier: physically remove the shipped units from on-hand.
// Runs once per shipment, whether the dispatch came from the admin or from a courier scan.
// Orders that predate reservations (no holds at all) are skipped: their stock was moved
// by the legacy path before the migration.
export async function consumeForShipment(
  tx: StockTx,
  input: { orderId: string; shipmentId: string; items: StockLine[]; actorId?: string },
) {
  const done = await tx.inventoryLedgerEntry.findFirst({
    where: { type: "ORDER_DISPATCHED", referenceType: "SHIPMENT", reference: input.shipmentId },
    select: { id: true },
  });
  if (done) return { consumed: 0, alreadyConsumed: true };
  if (!(await hasStockHolds(tx, input.orderId))) return { consumed: 0, legacyOrder: true };

  let consumed = 0;
  for (const item of input.items) {
    assertPositiveInt(item.quantity, "quantity");
    let remaining = item.quantity;
    const holds = await tx.stockReservation.findMany({
      where: { orderId: input.orderId, variantId: item.variantId, status: "ACTIVE" },
      orderBy: { createdAt: "asc" },
      select: { id: true, warehouseId: true, quantity: true },
    });
    for (const hold of holds) {
      if (remaining <= 0) break;
      const take = Math.min(hold.quantity, remaining);
      const left = hold.quantity - take;

      const claimed = await tx.stockReservation.updateMany({
        where: { id: hold.id, status: "ACTIVE", quantity: hold.quantity },
        data: { quantity: left, status: left === 0 ? "CONSUMED" : "ACTIVE" },
      });
      if (claimed.count !== 1) throw new Error("RESERVATION_CHANGED");

      const rows = await tx.$queryRaw<{ newOnHand: number }[]>`
        UPDATE "VariantWarehouseStock"
        SET "onHand" = "onHand" - ${take},
            "reserved" = "reserved" - ${take},
            "version" = "version" + 1,
            "updatedAt" = CURRENT_TIMESTAMP
        WHERE "variantId" = ${item.variantId}
          AND "warehouseId" = ${hold.warehouseId}
          AND "reserved" >= ${take}
          AND "onHand" >= ${take}
        RETURNING "onHand" AS "newOnHand"`;
      if (rows.length !== 1) throw new Error("RESERVATION_OUT_OF_SYNC");

      const newOnHand = Number(rows[0]!.newOnHand);
      await writeLedger(tx, {
        warehouseId: hold.warehouseId,
        variantId: item.variantId,
        type: "ORDER_DISPATCHED",
        delta: -take,
        previousOnHand: newOnHand + take,
        newOnHand,
        referenceType: "SHIPMENT",
        reference: input.shipmentId,
        idempotencyKey: `dispatch:${input.shipmentId}:${hold.id}`,
        actorId: input.actorId,
      });
      remaining -= take;
      consumed += take;
    }
    if (remaining > 0) throw new Error("RESERVATION_OUT_OF_SYNC");
  }
  return { consumed };
}

// Adds sellable stock back: an unshipped cancellation (legacy orders), a received return
// that passed inspection, a purchase receipt, or an opening balance.
export async function restockVariant(
  tx: StockTx,
  input: {
    variantId: string;
    warehouseId: string;
    quantity: number;
    type: "OPENING_BALANCE" | "CUSTOMER_RETURN_RECEIVED" | "RETURN_RESTOCKED" | "ORDER_RESERVATION_RELEASED" | "PURCHASE_RECEIVED" | "MANUAL_INCREASE";
    referenceType?: string;
    reference?: string;
    reason?: string;
    idempotencyKey: string;
    actorId?: string;
  },
) {
  assertPositiveInt(input.quantity, "quantity");
  if (await alreadyLedgered(tx, input.idempotencyKey)) return { applied: false };

  const rows = await tx.$queryRaw<{ newOnHand: number }[]>`
    UPDATE "VariantWarehouseStock"
    SET "onHand" = "onHand" + ${input.quantity},
        "version" = "version" + 1,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "variantId" = ${input.variantId}
      AND "warehouseId" = ${input.warehouseId}
    RETURNING "onHand" AS "newOnHand"`;
  if (rows.length !== 1) throw new Error("STOCK_ROW_MISSING");

  await tx.productVariant.update({
    where: { id: input.variantId },
    data: { stock: { increment: input.quantity } },
  });

  const newOnHand = Number(rows[0]!.newOnHand);
  await writeLedger(tx, {
    warehouseId: input.warehouseId,
    variantId: input.variantId,
    type: input.type,
    delta: input.quantity,
    previousOnHand: newOnHand - input.quantity,
    newOnHand,
    referenceType: input.referenceType,
    reference: input.reference,
    reason: input.reason,
    idempotencyKey: input.idempotencyKey,
    actorId: input.actorId,
  });
  return { applied: true };
}

// Returned units that failed inspection: they physically return to the warehouse, so
// on-hand rises, and the same units are counted in `damaged`, so they never become
// sellable. Storefront stock is untouched.
export async function markDamagedReturn(
  tx: StockTx,
  input: {
    variantId: string;
    warehouseId: string;
    quantity: number;
    referenceType?: string;
    reference?: string;
    reason: string;
    idempotencyKey: string;
    actorId?: string;
  },
) {
  assertPositiveInt(input.quantity, "quantity");
  if (await alreadyLedgered(tx, input.idempotencyKey)) return { applied: false };

  const rows = await tx.$queryRaw<{ newOnHand: number }[]>`
    UPDATE "VariantWarehouseStock"
    SET "onHand" = "onHand" + ${input.quantity},
        "damaged" = "damaged" + ${input.quantity},
        "version" = "version" + 1,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "variantId" = ${input.variantId}
      AND "warehouseId" = ${input.warehouseId}
    RETURNING "onHand" AS "newOnHand"`;
  if (rows.length !== 1) throw new Error("STOCK_ROW_MISSING");

  const newOnHand = Number(rows[0]!.newOnHand);
  await writeLedger(tx, {
    warehouseId: input.warehouseId,
    variantId: input.variantId,
    type: "RETURN_DAMAGED",
    delta: input.quantity,
    previousOnHand: newOnHand - input.quantity,
    newOnHand,
    referenceType: input.referenceType,
    reference: input.reference,
    reason: input.reason,
    idempotencyKey: input.idempotencyKey,
    actorId: input.actorId,
  });
  return { applied: true };
}

// Owner or staff change to on-hand stock. A reason is mandatory. Refused if it would take
// on-hand below reserved + damaged, or below zero.
export async function adjustOnHand(
  tx: StockTx,
  input: {
    variantId: string;
    warehouseId: string;
    delta: number;
    type: "MANUAL_INCREASE" | "MANUAL_DECREASE" | "STOCK_CORRECTION" | "STOCK_LOST" | "STOCK_DAMAGED";
    reason: string;
    idempotencyKey: string;
    actorId: string;
  },
) {
  assertNonZeroInt(input.delta, "delta");
  if (!input.reason.trim()) throw new Error("REASON_REQUIRED");
  if (await alreadyLedgered(tx, input.idempotencyKey)) return { applied: false };

  const rows = await tx.$queryRaw<{ newOnHand: number }[]>`
    UPDATE "VariantWarehouseStock"
    SET "onHand" = "onHand" + ${input.delta},
        "version" = "version" + 1,
        "updatedAt" = CURRENT_TIMESTAMP
    WHERE "variantId" = ${input.variantId}
      AND "warehouseId" = ${input.warehouseId}
      AND ("onHand" + ${input.delta}) >= ("reserved" + "damaged")
      AND ("onHand" + ${input.delta}) >= 0
    RETURNING "onHand" AS "newOnHand"`;
  if (rows.length !== 1) throw new Error("ADJUSTMENT_WOULD_BREAK_RESERVATIONS");

  if (input.delta > 0) {
    await tx.productVariant.update({ where: { id: input.variantId }, data: { stock: { increment: input.delta } } });
  } else {
    const total = await tx.productVariant.updateMany({
      where: { id: input.variantId, stock: { gte: -input.delta } },
      data: { stock: { decrement: -input.delta } },
    });
    if (total.count !== 1) throw new Error("RESERVATION_OUT_OF_SYNC");
  }

  const newOnHand = Number(rows[0]!.newOnHand);
  await writeLedger(tx, {
    warehouseId: input.warehouseId,
    variantId: input.variantId,
    type: input.type,
    delta: input.delta,
    previousOnHand: newOnHand - input.delta,
    newOnHand,
    reason: input.reason.trim(),
    idempotencyKey: input.idempotencyKey,
    actorId: input.actorId,
  });
  return { applied: true };
}

// Cancellation: release holds if the order has them. Orders that predate reservations
// were deducted by the legacy path, so their units go back through restockVariant.
export async function releaseOrderStock(
  tx: StockTx,
  input: { orderId: string; items: StockLine[]; actorId?: string },
): Promise<"released" | "restored-legacy" | "nothing"> {
  if (await hasStockHolds(tx, input.orderId)) {
    await releaseReservations(tx, { orderId: input.orderId });
    return "released";
  }
  const hadLegacyDeduction = input.items.length > 0 && (await tx.inventoryMovement.count({ where: { orderId: input.orderId, reason: "ORDER_PLACED" } })) > 0;
  if (!hadLegacyDeduction) return "nothing";

  const warehouseId = await defaultWarehouseId(tx);
  for (const item of input.items) {
    await restockVariant(tx, {
      variantId: item.variantId,
      warehouseId,
      quantity: item.quantity,
      type: "ORDER_RESERVATION_RELEASED",
      referenceType: "ORDER",
      reference: input.orderId,
      reason: "Legacy order cancelled",
      idempotencyKey: `cancel:${input.orderId}:${item.variantId}`,
      actorId: input.actorId,
    });
  }
  return "restored-legacy";
}

// Reconciliation: does the storefront number match the warehouse rows?
export async function checkVariantSync(tx: StockTx, variantId: string) {
  const [variant, rows] = await Promise.all([
    tx.productVariant.findUnique({ where: { id: variantId }, select: { stock: true } }),
    tx.variantWarehouseStock.findMany({ where: { variantId }, select: { onHand: true, reserved: true, damaged: true } }),
  ]);
  const available = rows.reduce((sum, row) => sum + (row.onHand - row.reserved - row.damaged), 0);
  return { storefrontStock: variant?.stock ?? 0, warehouseAvailable: available, inSync: (variant?.stock ?? 0) === available };
}
