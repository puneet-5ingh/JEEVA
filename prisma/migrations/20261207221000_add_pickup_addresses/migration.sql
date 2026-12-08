-- Add nullable pickup-address references to existing shipments.
ALTER TABLE "Shipment"
ADD COLUMN "pickupAddressId" TEXT,
ADD COLUMN "pickupAddressSnapshot" JSONB;

-- Create owner-managed parcel pickup addresses.
CREATE TABLE "PickupAddress" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "contactName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "line1" TEXT NOT NULL,
    "line2" TEXT,
    "landmark" TEXT,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "pincode" VARCHAR(6) NOT NULL,
    "country" TEXT NOT NULL DEFAULT 'India',
    "gstin" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PickupAddress_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PickupAddress_isActive_isDefault_idx"
ON "PickupAddress"("isActive", "isDefault");

CREATE INDEX "PickupAddress_pincode_idx"
ON "PickupAddress"("pincode");

ALTER TABLE "Shipment"
ADD CONSTRAINT "Shipment_pickupAddressId_fkey"
FOREIGN KEY ("pickupAddressId")
REFERENCES "PickupAddress"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;