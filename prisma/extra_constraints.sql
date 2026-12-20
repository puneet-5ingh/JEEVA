-- Database-level integrity guards. Safe to run repeatedly (npm run db:constraints).
ALTER TABLE "ProductVariant" DROP CONSTRAINT IF EXISTS "variant_stock_non_negative";
ALTER TABLE "ProductVariant" ADD  CONSTRAINT "variant_stock_non_negative" CHECK ("stock" >= 0);

ALTER TABLE "Product" DROP CONSTRAINT IF EXISTS "product_price_non_negative";
ALTER TABLE "Product" ADD  CONSTRAINT "product_price_non_negative" CHECK ("price" >= 0);

ALTER TABLE "CartItem" DROP CONSTRAINT IF EXISTS "cartitem_qty_positive";
ALTER TABLE "CartItem" ADD  CONSTRAINT "cartitem_qty_positive" CHECK ("quantity" > 0);

ALTER TABLE "OrderItem" DROP CONSTRAINT IF EXISTS "orderitem_qty_positive";
ALTER TABLE "OrderItem" ADD  CONSTRAINT "orderitem_qty_positive" CHECK ("quantity" > 0);

ALTER TABLE "Review" DROP CONSTRAINT IF EXISTS "review_rating_range";
ALTER TABLE "Review" ADD  CONSTRAINT "review_rating_range" CHECK ("rating" BETWEEN 1 AND 5);

ALTER TABLE "Order" DROP CONSTRAINT IF EXISTS "order_total_non_negative";
ALTER TABLE "Order" ADD  CONSTRAINT "order_total_non_negative" CHECK ("grandTotal" >= 0);

-- Typo-tolerant search support (used in the search phase)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS "product_title_trgm" ON "Product" USING gin ("title" gin_trgm_ops);

-- Only one default warehouse may exist (partial unique index; Prisma cannot express this).
DROP INDEX IF EXISTS "Warehouse_one_default_idx";
CREATE UNIQUE INDEX "Warehouse_one_default_idx" ON "Warehouse" ("isDefault") WHERE "isDefault" = true;
