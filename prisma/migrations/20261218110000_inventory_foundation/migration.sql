-- Inventory foundation: warehouses, per-warehouse stock, append-only ledger, reservations.
-- Additive except for the backfill, which only INSERTs. Every check below runs inside this
-- migration's transaction, so a mismatch rolls the whole migration back.

-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('OPENING_BALANCE', 'ORDER_RESERVED', 'ORDER_RESERVATION_RELEASED', 'ORDER_DISPATCHED', 'PURCHASE_RECEIVED', 'CUSTOMER_RETURN_RECEIVED', 'RETURN_RESTOCKED', 'RETURN_DAMAGED', 'MANUAL_INCREASE', 'MANUAL_DECREASE', 'WAREHOUSE_TRANSFER_OUT', 'WAREHOUSE_TRANSFER_IN', 'STOCK_CORRECTION', 'STOCK_LOST', 'STOCK_DAMAGED');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'RELEASED', 'EXPIRED');

-- CreateTable
CREATE TABLE "Warehouse" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "managerName" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "addressLine" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" VARCHAR(6),
    "pickupAddressId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Warehouse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VariantWarehouseStock" (
    "id" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "onHand" INTEGER NOT NULL DEFAULT 0,
    "reserved" INTEGER NOT NULL DEFAULT 0,
    "damaged" INTEGER NOT NULL DEFAULT 0,
    "incoming" INTEGER NOT NULL DEFAULT 0,
    "reorderLevel" INTEGER NOT NULL DEFAULT 0,
    "safetyStock" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VariantWarehouseStock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryLedgerEntry" (
    "id" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "type" "LedgerEntryType" NOT NULL,
    "delta" INTEGER NOT NULL,
    "previousOnHand" INTEGER NOT NULL,
    "newOnHand" INTEGER NOT NULL,
    "referenceType" TEXT,
    "reference" TEXT,
    "reason" TEXT,
    "idempotencyKey" TEXT,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InventoryLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockReservation" (
    "id" TEXT NOT NULL,
    "orderId" TEXT,
    "variantId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StockReservation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Warehouse_code_key" ON "Warehouse"("code");
CREATE UNIQUE INDEX "Warehouse_pickupAddressId_key" ON "Warehouse"("pickupAddressId");
CREATE INDEX "Warehouse_isActive_idx" ON "Warehouse"("isActive");
CREATE UNIQUE INDEX "VariantWarehouseStock_variantId_warehouseId_key" ON "VariantWarehouseStock"("variantId", "warehouseId");
CREATE INDEX "VariantWarehouseStock_warehouseId_idx" ON "VariantWarehouseStock"("warehouseId");
CREATE UNIQUE INDEX "InventoryLedgerEntry_idempotencyKey_key" ON "InventoryLedgerEntry"("idempotencyKey");
CREATE INDEX "InventoryLedgerEntry_variantId_createdAt_idx" ON "InventoryLedgerEntry"("variantId", "createdAt");
CREATE INDEX "InventoryLedgerEntry_warehouseId_createdAt_idx" ON "InventoryLedgerEntry"("warehouseId", "createdAt");
CREATE UNIQUE INDEX "StockReservation_idempotencyKey_key" ON "StockReservation"("idempotencyKey");
CREATE INDEX "StockReservation_status_expiresAt_idx" ON "StockReservation"("status", "expiresAt");
CREATE INDEX "StockReservation_variantId_status_idx" ON "StockReservation"("variantId", "status");
CREATE INDEX "StockReservation_orderId_idx" ON "StockReservation"("orderId");

-- AddForeignKey
ALTER TABLE "Warehouse" ADD CONSTRAINT "Warehouse_pickupAddressId_fkey" FOREIGN KEY ("pickupAddressId") REFERENCES "PickupAddress"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VariantWarehouseStock" ADD CONSTRAINT "VariantWarehouseStock_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VariantWarehouseStock" ADD CONSTRAINT "VariantWarehouseStock_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryLedgerEntry" ADD CONSTRAINT "InventoryLedgerEntry_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryLedgerEntry" ADD CONSTRAINT "InventoryLedgerEntry_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "StockReservation" ADD CONSTRAINT "StockReservation_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Integrity checks (Prisma does not model CHECK constraints; these are enforced by PostgreSQL).
ALTER TABLE "VariantWarehouseStock" ADD CONSTRAINT "vws_quantities_valid" CHECK ("onHand" >= 0 AND "reserved" >= 0 AND "damaged" >= 0 AND "incoming" >= 0 AND "reorderLevel" >= 0 AND "safetyStock" >= 0 AND "reserved" + "damaged" <= "onHand");
ALTER TABLE "InventoryLedgerEntry" ADD CONSTRAINT "ledger_balance_consistent" CHECK ("delta" <> 0 AND "newOnHand" = "previousOnHand" + "delta" AND "newOnHand" >= 0 AND "previousOnHand" >= 0);
ALTER TABLE "StockReservation" ADD CONSTRAINT "reservation_quantity_positive" CHECK ("quantity" > 0);

-- Backfill 1: one default warehouse, linked to the default shipping origin when there is one.
INSERT INTO "Warehouse" ("id", "code", "name", "isDefault", "isActive", "pickupAddressId", "updatedAt")
SELECT 'wh_main_default', 'MAIN', 'Main warehouse', true, true,
       (SELECT "id" FROM "PickupAddress" WHERE "isDefault" = true AND "sellerId" IS NULL AND "isActive" = true ORDER BY "createdAt" LIMIT 1),
       CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "Warehouse");

-- Backfill 2: every variant's current stock becomes on-hand in the default warehouse.
INSERT INTO "VariantWarehouseStock" ("id", "variantId", "warehouseId", "onHand", "reserved", "damaged", "incoming", "reorderLevel", "safetyStock", "version", "updatedAt")
SELECT 'vws_' || v."id", v."id", w."id", v."stock", 0, 0, 0, v."lowStockThreshold", 0, 0, CURRENT_TIMESTAMP
FROM "ProductVariant" v
CROSS JOIN LATERAL (SELECT "id" FROM "Warehouse" WHERE "isDefault" = true ORDER BY "createdAt" LIMIT 1) w
ON CONFLICT ("variantId", "warehouseId") DO NOTHING;

-- Backfill 3: opening balance ledger entries, so the ledger reconciles from day one.
INSERT INTO "InventoryLedgerEntry" ("id", "warehouseId", "variantId", "type", "delta", "previousOnHand", "newOnHand", "reason", "idempotencyKey", "createdAt")
SELECT 'led_open_' || v."id", w."id", v."id", 'OPENING_BALANCE', v."stock", 0, v."stock",
       'Opening balance migrated from ProductVariant.stock', 'opening-balance:' || v."id", CURRENT_TIMESTAMP
FROM "ProductVariant" v
CROSS JOIN LATERAL (SELECT "id" FROM "Warehouse" WHERE "isDefault" = true ORDER BY "createdAt" LIMIT 1) w
WHERE v."stock" > 0
ON CONFLICT ("idempotencyKey") DO NOTHING;

-- Verification: refuse to finish if the backfill does not match the existing stock.
DO $$
BEGIN
  IF (SELECT COUNT(*) FROM "ProductVariant") <> (SELECT COUNT(*) FROM "VariantWarehouseStock") THEN
    RAISE EXCEPTION 'Inventory backfill mismatch: variant count differs from VariantWarehouseStock count';
  END IF;
  IF (SELECT COALESCE(SUM("stock"), 0) FROM "ProductVariant") <> (SELECT COALESCE(SUM("onHand"), 0) FROM "VariantWarehouseStock") THEN
    RAISE EXCEPTION 'Inventory backfill mismatch: total stock differs after backfill';
  END IF;
  IF (SELECT COALESCE(SUM("delta"), 0) FROM "InventoryLedgerEntry") <> (SELECT COALESCE(SUM("onHand"), 0) FROM "VariantWarehouseStock") THEN
    RAISE EXCEPTION 'Inventory backfill mismatch: opening ledger does not reconcile to on-hand stock';
  END IF;
END $$;

-- Append-only ledger: UPDATE and DELETE are rejected. Corrections must be new compensating entries.
CREATE OR REPLACE FUNCTION "inventory_ledger_append_only"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'InventoryLedgerEntry is append-only; record a compensating entry instead';
END;
$$;

CREATE TRIGGER "InventoryLedgerEntry_append_only"
BEFORE UPDATE OR DELETE ON "InventoryLedgerEntry"
FOR EACH ROW EXECUTE FUNCTION "inventory_ledger_append_only"();
