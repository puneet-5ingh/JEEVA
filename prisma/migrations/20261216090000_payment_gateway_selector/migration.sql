-- JEEVA: YOUPI PG + admin payment gateway selector (forward-only, additive).
-- No existing row is changed or deleted. Existing Razorpay/COD payments keep
-- their provider, references and status.

ALTER TYPE "PaymentProvider" ADD VALUE IF NOT EXISTS 'YOUPI';

ALTER TABLE "Payment"
  ADD COLUMN IF NOT EXISTS "providerStatus" TEXT,
  ADD COLUMN IF NOT EXISTS "providerCheckoutUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT,
  ADD COLUMN IF NOT EXISTS "lastVerifiedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "Payment_idempotencyKey_key" ON "Payment"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "Payment_provider_status_createdAt_idx" ON "Payment"("provider", "status", "createdAt");

CREATE TABLE IF NOT EXISTS "PaymentGatewaySetting" (
  "id" TEXT NOT NULL DEFAULT 'default',
  "activeGateway" "PaymentProvider",
  "updatedById" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentGatewaySetting_pkey" PRIMARY KEY ("id")
);
