-- CreateEnum
CREATE TYPE "SellerCommissionType" AS ENUM ('PERCENTAGE', 'FIXED');

-- CreateEnum
CREATE TYPE "SellerPayoutStatus" AS ENUM ('DRAFT', 'APPROVED', 'PROCESSING', 'PAID', 'FAILED');



-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "commissionTypeSnapshot" "SellerCommissionType",
ADD COLUMN     "commissionValueSnapshot" DECIMAL(12,2),
ADD COLUMN     "pickupAddressSnapshot" JSONB,
ADD COLUMN     "sellerBusinessNameSnapshot" TEXT,
ADD COLUMN     "sellerCostPriceSnapshot" DECIMAL(12,2),
ADD COLUMN     "sellerId" TEXT,
ADD COLUMN     "sellerNameSnapshot" TEXT;

-- AlterTable
ALTER TABLE "PickupAddress" ADD COLUMN     "sellerId" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "commissionType" "SellerCommissionType" NOT NULL DEFAULT 'PERCENTAGE',
ADD COLUMN     "commissionValue" DECIMAL(12,2),
ADD COLUMN     "pickupAddressId" TEXT,
ADD COLUMN     "sellerCostPrice" DECIMAL(12,2),
ADD COLUMN     "sellerId" TEXT;

-- AlterTable
ALTER TABLE "Shipment" ADD COLUMN     "sellerId" TEXT;

-- CreateTable
CREATE TABLE "Seller" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "businessName" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "gstin" TEXT,
    "commissionType" "SellerCommissionType" NOT NULL DEFAULT 'PERCENTAGE',
    "commissionValue" DECIMAL(12,2),
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Seller_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerLedgerEntry" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "orderId" TEXT,
    "orderItemId" TEXT,
    "entryType" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "description" TEXT,
    "reference" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellerLedgerEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SellerPayout" (
    "id" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" "SellerPayoutStatus" NOT NULL DEFAULT 'DRAFT',
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "reference" TEXT,
    "note" TEXT,
    "createdBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SellerPayout_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Seller_status_name_idx" ON "Seller"("status", "name");

-- CreateIndex
CREATE INDEX "Seller_email_idx" ON "Seller"("email");

-- CreateIndex
CREATE INDEX "Seller_phone_idx" ON "Seller"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "SellerLedgerEntry_idempotencyKey_key" ON "SellerLedgerEntry"("idempotencyKey");

-- CreateIndex
CREATE INDEX "SellerLedgerEntry_sellerId_createdAt_idx" ON "SellerLedgerEntry"("sellerId", "createdAt");

-- CreateIndex
CREATE INDEX "SellerLedgerEntry_orderId_idx" ON "SellerLedgerEntry"("orderId");

-- CreateIndex
CREATE INDEX "SellerLedgerEntry_orderItemId_idx" ON "SellerLedgerEntry"("orderItemId");

-- CreateIndex
CREATE INDEX "SellerLedgerEntry_entryType_createdAt_idx" ON "SellerLedgerEntry"("entryType", "createdAt");

-- CreateIndex
CREATE INDEX "SellerPayout_sellerId_status_createdAt_idx" ON "SellerPayout"("sellerId", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_pickupAddressId_fkey" FOREIGN KEY ("pickupAddressId") REFERENCES "PickupAddress"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PickupAddress" ADD CONSTRAINT "PickupAddress_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Shipment" ADD CONSTRAINT "Shipment_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerLedgerEntry" ADD CONSTRAINT "SellerLedgerEntry_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerPayout" ADD CONSTRAINT "SellerPayout_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
