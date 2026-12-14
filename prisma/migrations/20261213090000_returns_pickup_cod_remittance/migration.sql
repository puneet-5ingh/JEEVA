-- JEEVA: reverse pickups for returns + COD remittance reconciliation.
-- Forward-only and additive: new tables only, no existing data touched.

CREATE TABLE IF NOT EXISTS "ReturnPickup" (
  "id" TEXT NOT NULL,
  "returnRequestId" TEXT NOT NULL,
  "channelOrderId" TEXT NOT NULL,
  "generation" INTEGER NOT NULL DEFAULT 1,
  "providerOrderId" TEXT,
  "providerShipmentId" TEXT,
  "trackingNumber" TEXT,
  "courier" TEXT,
  "trackingUrl" TEXT,
  "state" TEXT NOT NULL DEFAULT 'CREATING',
  "providerStatus" TEXT,
  "lastProviderError" TEXT,
  "lastEventAt" TIMESTAMP(3),
  "pickupAddressSnapshot" JSONB,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ReturnPickup_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ReturnPickup_returnRequestId_key" ON "ReturnPickup"("returnRequestId");
CREATE UNIQUE INDEX IF NOT EXISTS "ReturnPickup_channelOrderId_key" ON "ReturnPickup"("channelOrderId");
CREATE UNIQUE INDEX IF NOT EXISTS "ReturnPickup_trackingNumber_key" ON "ReturnPickup"("trackingNumber");
CREATE INDEX IF NOT EXISTS "ReturnPickup_state_idx" ON "ReturnPickup"("state");
ALTER TABLE "ReturnPickup" DROP CONSTRAINT IF EXISTS "ReturnPickup_returnRequestId_fkey";
ALTER TABLE "ReturnPickup" ADD CONSTRAINT "ReturnPickup_returnRequestId_fkey"
  FOREIGN KEY ("returnRequestId") REFERENCES "ReturnRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "CodRemittance" (
  "id" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "remittedAt" TIMESTAMP(3) NOT NULL,
  "collectedTotal" DECIMAL(12,2) NOT NULL,
  "deductionTotal" DECIMAL(12,2) NOT NULL,
  "netAmount" DECIMAL(12,2) NOT NULL,
  "evidenceNote" TEXT NOT NULL,
  "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CodRemittance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CodRemittance_amounts_check" CHECK ("collectedTotal" >= 0 AND "deductionTotal" >= 0 AND "netAmount" = "collectedTotal" - "deductionTotal")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CodRemittance_reference_key" ON "CodRemittance"("reference");
CREATE INDEX IF NOT EXISTS "CodRemittance_remittedAt_idx" ON "CodRemittance"("remittedAt");

CREATE TABLE IF NOT EXISTS "CodRemittanceLine" (
  "id" TEXT NOT NULL,
  "remittanceId" TEXT NOT NULL,
  "shipmentId" TEXT NOT NULL,
  "orderId" TEXT NOT NULL,
  "expectedAmount" DECIMAL(12,2) NOT NULL,
  "collectedAmount" DECIMAL(12,2) NOT NULL,
  "deduction" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "note" TEXT,
  CONSTRAINT "CodRemittanceLine_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CodRemittanceLine_amounts_check" CHECK ("collectedAmount" >= 0 AND "deduction" >= 0 AND "expectedAmount" >= 0)
);
-- One parcel's COD can be remitted only once.
CREATE UNIQUE INDEX IF NOT EXISTS "CodRemittanceLine_shipmentId_key" ON "CodRemittanceLine"("shipmentId");
CREATE INDEX IF NOT EXISTS "CodRemittanceLine_orderId_idx" ON "CodRemittanceLine"("orderId");
ALTER TABLE "CodRemittanceLine" DROP CONSTRAINT IF EXISTS "CodRemittanceLine_remittanceId_fkey";
ALTER TABLE "CodRemittanceLine" ADD CONSTRAINT "CodRemittanceLine_remittanceId_fkey"
  FOREIGN KEY ("remittanceId") REFERENCES "CodRemittance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CodRemittanceLine" DROP CONSTRAINT IF EXISTS "CodRemittanceLine_shipmentId_fkey";
ALTER TABLE "CodRemittanceLine" ADD CONSTRAINT "CodRemittanceLine_shipmentId_fkey"
  FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
