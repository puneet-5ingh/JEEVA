-- Premium product content blocks and review photos. Additive only.
ALTER TABLE "Product" ADD COLUMN "richContent" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "Review" ADD COLUMN "photos" TEXT[] DEFAULT ARRAY[]::TEXT[];
