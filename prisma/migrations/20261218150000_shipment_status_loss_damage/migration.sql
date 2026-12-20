-- Additive only: LOST and DAMAGED shipment states (previously both were mapped to FAILED).
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'LOST';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'DAMAGED';
