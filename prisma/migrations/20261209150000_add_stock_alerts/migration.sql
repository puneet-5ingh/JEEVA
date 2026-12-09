CREATE TABLE "StockAlert" (
  "id" TEXT NOT NULL,
  "userId" TEXT,
  "variantId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "whatsappOptIn" BOOLEAN NOT NULL DEFAULT false,
  "notifiedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StockAlert_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StockAlert_variantId_email_key" ON "StockAlert"("variantId","email");
CREATE INDEX "StockAlert_notifiedAt_createdAt_idx" ON "StockAlert"("notifiedAt","createdAt");
CREATE INDEX "StockAlert_userId_idx" ON "StockAlert"("userId");
ALTER TABLE "StockAlert" ADD CONSTRAINT "StockAlert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "StockAlert" ADD CONSTRAINT "StockAlert_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
