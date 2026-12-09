CREATE TABLE "ShipmentItem" (
  "id" TEXT NOT NULL,
  "shipmentId" TEXT NOT NULL,
  "orderItemId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ShipmentItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ShipmentItem_quantity_check" CHECK ("quantity" > 0)
);

CREATE UNIQUE INDEX "ShipmentItem_shipmentId_orderItemId_key"
  ON "ShipmentItem"("shipmentId", "orderItemId");
CREATE INDEX "ShipmentItem_orderItemId_idx"
  ON "ShipmentItem"("orderItemId");

ALTER TABLE "ShipmentItem"
  ADD CONSTRAINT "ShipmentItem_shipmentId_fkey"
  FOREIGN KEY ("shipmentId") REFERENCES "Shipment"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ShipmentItem"
  ADD CONSTRAINT "ShipmentItem_orderItemId_fkey"
  FOREIGN KEY ("orderItemId") REFERENCES "OrderItem"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
