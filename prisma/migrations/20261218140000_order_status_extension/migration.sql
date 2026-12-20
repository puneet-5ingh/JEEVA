-- Additive only: new OrderStatus values. No rows change, nothing is dropped.
-- Dispatch and booking accept only PACKING/SHIPPED and CONFIRMED..SHIPPED, so
-- ON_HOLD and EXCEPTION automatically block shipping.
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PAYMENT_PENDING';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'ON_HOLD';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'EXCEPTION';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_FULFILLED';
ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'FULFILLED';
