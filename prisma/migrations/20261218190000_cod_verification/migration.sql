-- COD confirmation by emailed code for high-value or risky COD orders.
ALTER TYPE "OtpPurpose" ADD VALUE IF NOT EXISTS 'COD_VERIFY';

ALTER TABLE "Order"
    ADD COLUMN "codVerificationRequired" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "codVerifiedAt" TIMESTAMP(3);
