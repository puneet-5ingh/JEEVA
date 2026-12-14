-- JEEVA: Super Admin two-factor authentication (forward-only, additive).
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "totpSecretEnc" TEXT,
  ADD COLUMN IF NOT EXISTS "totpEnabledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "totpLastCounter" INTEGER,
  ADD COLUMN IF NOT EXISTS "recoveryCodeHashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "secondFactorFailures" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Session"
  ADD COLUMN IF NOT EXISTS "secondFactorAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "secondFactorAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "totpEnrolSecretEnc" TEXT,
  ADD COLUMN IF NOT EXISTS "ip" TEXT,
  ADD COLUMN IF NOT EXISTS "userAgent" TEXT,
  ADD COLUMN IF NOT EXISTS "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Existing owner sessions predate 2FA: sign them out so the owner must enrol.
-- (Customer and staff sessions are untouched.)
DELETE FROM "Session" s USING "User" u
WHERE s."userId" = u."id" AND u."role" = 'SUPER_ADMIN';
