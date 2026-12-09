CREATE TYPE "SupplierSettlementMode" AS ENUM ('FULL_ACTUAL_COST', 'DEDUCT_SHIPPING_AND_COMMISSION');

ALTER TABLE "Seller"
ADD COLUMN "settlementMode" "SupplierSettlementMode";
