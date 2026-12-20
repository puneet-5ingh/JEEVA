-- Inventory wiring: COD holds never expire, so expiresAt becomes optional.
-- Additive only. Indexes support the ledger lookups used by dispatch and reconciliation.
ALTER TABLE "StockReservation" ALTER COLUMN "expiresAt" DROP NOT NULL;

CREATE INDEX "InventoryLedgerEntry_referenceType_reference_idx" ON "InventoryLedgerEntry"("referenceType", "reference");
CREATE INDEX "InventoryMovement_orderId_idx" ON "InventoryMovement"("orderId");
