-- Owner-controlled order automation rules. Additive only; defaults keep every rule OFF.
CREATE TABLE "OrderAutomationRule" (
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "thresholdHours" INTEGER,
    "lastRunAt" TIMESTAMP(3),
    "lastRunSummary" TEXT,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrderAutomationRule_pkey" PRIMARY KEY ("key")
);
