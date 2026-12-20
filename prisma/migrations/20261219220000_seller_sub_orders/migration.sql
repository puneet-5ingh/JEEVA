-- Seller sub-orders: one fulfilment record per (order, seller). Additive only.
-- Existing orders, items, shipments and payments are not changed.

-- CreateEnum
CREATE TYPE "SellerFulfilmentStatus" AS ENUM ('NEW', 'ACCEPTED', 'PACKED', 'READY_TO_SHIP', 'CANCELLED');

-- CreateTable
CREATE TABLE "SellerSubOrder" (
    "id" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "status" "SellerFulfilmentStatus" NOT NULL DEFAULT 'NEW',
    "acceptedAt" TIMESTAMP(3),
    "packedAt" TIMESTAMP(3),
    "readyAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancellationRequestedAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "sellerNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SellerSubOrder_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SellerSubOrder_orderId_sellerId_key" ON "SellerSubOrder"("orderId", "sellerId");

-- CreateIndex
CREATE INDEX "SellerSubOrder_sellerId_status_idx" ON "SellerSubOrder"("sellerId", "status");

-- CreateIndex
CREATE INDEX "SellerSubOrder_orderId_idx" ON "SellerSubOrder"("orderId");

-- AddForeignKey
ALTER TABLE "SellerSubOrder" ADD CONSTRAINT "SellerSubOrder_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SellerSubOrder" ADD CONSTRAINT "SellerSubOrder_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "Seller"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill: open orders get a NEW sub-order for each seller with items; cancelled or refunded orders get CANCELLED.
-- Orders already shipped or delivered get no sub-order, so they do not appear in the fulfilment queue.
INSERT INTO "SellerSubOrder" ("id", "orderId", "sellerId", "status", "cancelledAt", "createdAt", "updatedAt")
SELECT
    'ssub_' || md5(pairs."orderId" || ':' || pairs."sellerId"),
    pairs."orderId",
    pairs."sellerId",
    CASE WHEN o."status" IN ('CANCELLED', 'REFUNDED') THEN 'CANCELLED'::"SellerFulfilmentStatus" ELSE 'NEW'::"SellerFulfilmentStatus" END,
    CASE WHEN o."status" IN ('CANCELLED', 'REFUNDED') THEN CURRENT_TIMESTAMP ELSE NULL END,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM (SELECT DISTINCT "orderId", "sellerId" FROM "OrderItem" WHERE "sellerId" IS NOT NULL) AS pairs
JOIN "Order" AS o ON o."id" = pairs."orderId"
WHERE o."status" IN ('ORDER_PLACED', 'PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING', 'PACKING', 'PAYMENT_PENDING', 'ON_HOLD', 'EXCEPTION', 'CANCELLED', 'REFUNDED')
ON CONFLICT ("orderId", "sellerId") DO NOTHING;
