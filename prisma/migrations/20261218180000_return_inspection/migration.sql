-- Return inspection: every received return is graded and split into
-- restockQty (sellable) and damagedQty (kept in on-hand, excluded from sale).
CREATE TYPE "ReturnCondition" AS ENUM ('GOOD', 'MIXED', 'USED', 'DAMAGED', 'WRONG_ITEM', 'MISSING_PARTS');

CREATE TABLE "ReturnInspection" (
    "id" TEXT NOT NULL,
    "returnRequestId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "restockQty" INTEGER NOT NULL,
    "damagedQty" INTEGER NOT NULL,
    "condition" "ReturnCondition" NOT NULL,
    "note" TEXT,
    "inspectedById" TEXT,
    "inspectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReturnInspection_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ReturnInspection_quantities_valid" CHECK (
        "quantity" > 0 AND "restockQty" >= 0 AND "damagedQty" >= 0
        AND "restockQty" + "damagedQty" = "quantity"
    )
);

CREATE UNIQUE INDEX "ReturnInspection_returnRequestId_key" ON "ReturnInspection"("returnRequestId");

ALTER TABLE "ReturnInspection" ADD CONSTRAINT "ReturnInspection_returnRequestId_fkey"
    FOREIGN KEY ("returnRequestId") REFERENCES "ReturnRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "ReturnInspection" ADD CONSTRAINT "ReturnInspection_inspectedById_fkey"
    FOREIGN KEY ("inspectedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
