-- JEEVA: Shiprocket automated fulfilment (forward-only, additive, no data loss).
-- New enum values. ADD VALUE IF NOT EXISTS is safe to re-run.
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'NDR';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'RTO_INITIATED';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'RTO_IN_TRANSIT';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'RTO_DELIVERED';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

-- Shipment: provider booking + tracking columns (all nullable or defaulted).
ALTER TABLE "Shipment"
  ADD COLUMN IF NOT EXISTS "providerOrderId" TEXT,
  ADD COLUMN IF NOT EXISTS "channelOrderId" TEXT,
  ADD COLUMN IF NOT EXISTS "courierCompanyId" INTEGER,
  ADD COLUMN IF NOT EXISTS "bookingState" TEXT,
  ADD COLUMN IF NOT EXISTS "bookingAttempt" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "bookingLockedUntil" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastProviderError" TEXT,
  ADD COLUMN IF NOT EXISTS "labelUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "manifestUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "pickupScheduledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "pickupTokenNumber" TEXT,
  ADD COLUMN IF NOT EXISTS "weightGrams" INTEGER,
  ADD COLUMN IF NOT EXISTS "lengthCm" INTEGER,
  ADD COLUMN IF NOT EXISTS "breadthCm" INTEGER,
  ADD COLUMN IF NOT EXISTS "heightCm" INTEGER,
  ADD COLUMN IF NOT EXISTS "providerStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "lastEventAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "lastSyncedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "ndrReason" TEXT,
  ADD COLUMN IF NOT EXISTS "ndrAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "rtoInitiatedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "parcelValue" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "bookingLeaseToken" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Shipment_channelOrderId_key" ON "Shipment"("channelOrderId");
CREATE INDEX IF NOT EXISTS "Shipment_bookingState_idx" ON "Shipment"("bookingState");
CREATE INDEX IF NOT EXISTS "Shipment_status_lastSyncedAt_idx" ON "Shipment"("status", "lastSyncedAt");

-- ShipmentEvent: provider dedupe key (NULLs are distinct, so manual events are unaffected).
ALTER TABLE "ShipmentEvent" ADD COLUMN IF NOT EXISTS "providerEventKey" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "ShipmentEvent_shipmentId_providerEventKey_key"
  ON "ShipmentEvent"("shipmentId", "providerEventKey");

-- PickupAddress: Shiprocket pickup location nickname.
ALTER TABLE "PickupAddress" ADD COLUMN IF NOT EXISTS "shiprocketPickupLocation" TEXT;
