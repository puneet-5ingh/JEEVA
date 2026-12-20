-- AlterEnum
ALTER TYPE "ProductStatus" ADD VALUE 'PENDING_APPROVAL';

-- AlterTable
ALTER TABLE "Product" ADD COLUMN "reviewNote" TEXT;
