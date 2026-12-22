-- Data fix approved by the owner: parcels of cancelled orders that were never booked with a courier
-- (no courier order id and no AWB) are closed. Booked parcels are not touched; they stay open until the
-- owner cancels the booking with the courier. Safe to run more than once.
UPDATE "Shipment" AS s
SET "status" = 'CANCELLED',
    "cancelledAt" = COALESCE(s."cancelledAt", CURRENT_TIMESTAMP)
FROM "Order" AS o
WHERE s."orderId" = o."id"
  AND o."status" = 'CANCELLED'
  AND s."status" = 'CREATED'
  AND s."providerOrderId" IS NULL
  AND s."trackingNumber" IS NULL;
