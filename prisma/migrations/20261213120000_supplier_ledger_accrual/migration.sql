-- JEEVA: supplier ledger accrual bookkeeping (forward-only, additive, nullable).
ALTER TABLE "SellerLedgerEntry"
  ADD COLUMN IF NOT EXISTS "quantity" INTEGER,
  ADD COLUMN IF NOT EXISTS "settlementModeSnapshot" "SupplierSettlementMode";
ALTER TABLE "OrderItem"
  ADD COLUMN IF NOT EXISTS "supplierAccruedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "settlementModeSnapshot" "SupplierSettlementMode";
-- Fast lookup of items still awaiting supplier accrual.
CREATE INDEX IF NOT EXISTS "OrderItem_sellerId_supplierAccruedAt_idx" ON "OrderItem"("sellerId", "supplierAccruedAt");
-- Backfill: items that already have an accrual entry are marked accrued (no-op on new installs).
UPDATE "OrderItem" oi SET "supplierAccruedAt" = e."createdAt"
FROM "SellerLedgerEntry" e
WHERE e."idempotencyKey" = 'accrual:' || oi."id" AND oi."supplierAccruedAt" IS NULL;
