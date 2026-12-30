-- Additive only: a new application status and a list of requested documents.
ALTER TYPE "SellerApplicationStatus" ADD VALUE IF NOT EXISTS 'MORE_INFO';
ALTER TABLE "SellerApplication" ADD COLUMN IF NOT EXISTS "requestedDocs" TEXT[] DEFAULT ARRAY[]::TEXT[];
