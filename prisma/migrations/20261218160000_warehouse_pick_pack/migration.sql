-- Warehouse pick and pack. Additive: new enum and two new tables. No existing rows change.
CREATE TYPE "PickStatus" AS ENUM ('PENDING', 'PICKING', 'PICKED', 'PACKED');

CREATE TABLE "ShipmentPick" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "status" "PickStatus" NOT NULL DEFAULT 'PENDING',
    "pickingStartedAt" TIMESTAMP(3),
    "pickingById" TEXT,
    "pickedAt" TIMESTAMP(3),
    "pickedById" TEXT,
    "packedAt" TIMESTAMP(3),
    "packedById" TEXT,
    "packNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ShipmentPick_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ShipmentPick_shipmentId_key" ON "ShipmentPick"("shipmentId");
CREATE INDEX "ShipmentPick_status_idx" ON "ShipmentPick"("status");

CREATE TABLE "ShipmentPickLine" (
    "id" TEXT NOT NULL,
    "pickId" TEXT NOT NULL,
    "shipmentItemId" TEXT NOT NULL,
    "expectedQty" INTEGER NOT NULL,
    "pickedQty" INTEGER NOT NULL DEFAULT 0,
    "lastScannedAt" TIMESTAMP(3),
    CONSTRAINT "ShipmentPickLine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ShipmentPickLine_shipmentItemId_key" ON "ShipmentPickLine"("shipmentItemId");
CREATE INDEX "ShipmentPickLine_pickId_idx" ON "ShipmentPickLine"("pickId");

-- Never over-pick, never pick a negative count, never an empty line.
ALTER TABLE "ShipmentPickLine" ADD CONSTRAINT "ShipmentPickLine_quantities_valid"
    CHECK ("expectedQty" > 0 AND "pickedQty" >= 0 AND "pickedQty" <= "expectedQty");

ALTER TABLE "ShipmentPick" ADD CONSTRAINT "ShipmentPick_shipmentId_fkey"
    FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShipmentPick" ADD CONSTRAINT "ShipmentPick_pickingById_fkey"
    FOREIGN KEY ("pickingById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ShipmentPick" ADD CONSTRAINT "ShipmentPick_pickedById_fkey"
    FOREIGN KEY ("pickedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ShipmentPick" ADD CONSTRAINT "ShipmentPick_packedById_fkey"
    FOREIGN KEY ("packedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ShipmentPickLine" ADD CONSTRAINT "ShipmentPickLine_pickId_fkey"
    FOREIGN KEY ("pickId") REFERENCES "ShipmentPick"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShipmentPickLine" ADD CONSTRAINT "ShipmentPickLine_shipmentItemId_fkey"
    FOREIGN KEY ("shipmentItemId") REFERENCES "ShipmentItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
