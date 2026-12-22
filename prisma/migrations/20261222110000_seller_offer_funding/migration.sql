-- Seller offers at checkout: record the list price, the offer applied and the seller-funded amounts.
-- Additive only; existing order items get 0 / NULL.
ALTER TABLE "OrderItem"
  ADD COLUMN "listPriceSnapshot" DECIMAL(12,2),
  ADD COLUMN "promotionIdSnapshot" TEXT,
  ADD COLUMN "offerTitleSnapshot" TEXT,
  ADD COLUMN "sellerOfferDiscount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN "sellerShippingWaiver" DECIMAL(12,2) NOT NULL DEFAULT 0;
