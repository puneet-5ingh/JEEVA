-- Short-pick exceptions. Additive: new enums, new column (default 0), new table. Existing rows are unchanged.
CREATE TYPE "ShortReason" AS ENUM ('OUT_OF_STOCK', 'DAMAGED', 'NOT_FOUND', 'OTHER');
CREATE TYPE "PickExceptionStatus" AS ENUM ('OPEN', 'WAITING_STOCK', 'RESOLVED');
CREATE TYPE "PickResolution" AS ENUM ('FOUND', 'SHIP_WITHOUT_ITEM', 'CANCEL_ORDER');

ALTER TABLE "ShipmentPickLine" ADD COLUMN "shortQty" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ShipmentPickLine" DROP CONSTRAINT "ShipmentPickLine_quantities_valid";
ALTER TABLE "ShipmentPickLine" ADD CONSTRAINT "ShipmentPickLine_quantities_valid"
    CHECK ("expectedQty" > 0 AND "pickedQty" >= 0 AND "shortQty" >= 0 AND "pickedQty" + "shortQty" <= "expectedQty");

CREATE TABLE "PickException" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "pickLineId" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "shortQty" INTEGER NOT NULL,
    "reason" "ShortReason" NOT NULL,
    "note" TEXT,
    "status" "PickExceptionStatus" NOT NULL DEFAULT 'OPEN',
    "resolution" "PickResolution",
    "resolutionNote" TEXT,
    "reportedById" TEXT,
    "resolvedById" TEXT,
    "reportedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),
    CONSTRAINT "PickException_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PickException_shortQty_positive" CHECK ("shortQty" > 0)
);

CREATE INDEX "PickException_shipmentId_status_idx" ON "PickException"("shipmentId", "status");
CREATE INDEX "PickException_orderId_status_idx" ON "PickException"("orderId", "status");

ALTER TABLE "PickException" ADD CONSTRAINT "PickException_shipmentId_fkey"
    FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PickException" ADD CONSTRAINT "PickException_pickLineId_fkey"
    FOREIGN KEY ("pickLineId") REFERENCES "ShipmentPickLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PickException" ADD CONSTRAINT "PickException_orderId_fkey"
    FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PickException" ADD CONSTRAINT "PickException_reportedById_fkey"
    FOREIGN KEY ("reportedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "PickException" ADD CONSTRAINT "PickException_resolvedById_fkey"
    FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
