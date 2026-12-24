-- AI Corporate OS, Phase 1. Additive only: new enums and Ai* tables. No existing table or row changes.

-- CreateEnum
CREATE TYPE "AiTaskStatus" AS ENUM ('QUEUED', 'BLOCKED', 'RUNNING', 'WAITING_APPROVAL', 'REVIEW', 'VERIFIED', 'DONE', 'FAILED', 'ESCALATED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AiApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CHANGES_REQUESTED', 'EXPIRED', 'USED');

-- CreateEnum
CREATE TYPE "AiMemoryStatus" AS ENUM ('PROPOSED', 'VERIFIED', 'APPROVED', 'SUPERSEDED');

-- CreateTable
CREATE TABLE "AiDepartment" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "directorAgentId" TEXT,
    "maxLevel" TEXT NOT NULL DEFAULT 'L1',
    "phase" INTEGER NOT NULL DEFAULT 1,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiDepartment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiAgent" (
    "id" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reportsTo" TEXT,
    "model" TEXT NOT NULL,
    "focus" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "tools" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "dataScopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "memoryRead" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "memoryWrite" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxLevel" TEXT NOT NULL DEFAULT 'L1',
    "maxTokens" INTEGER NOT NULL DEFAULT 30000,
    "maxToolCalls" INTEGER NOT NULL DEFAULT 15,
    "schedule" TEXT NOT NULL DEFAULT 'on_demand',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "configHash" TEXT NOT NULL,
    "syncedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiAgent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiProject" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "departments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiTask" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "projectId" TEXT,
    "departmentId" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "objective" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 2,
    "deadline" TIMESTAMP(3),
    "approvalLevel" TEXT NOT NULL DEFAULT 'L1',
    "status" "AiTaskStatus" NOT NULL DEFAULT 'QUEUED',
    "dedupeKey" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "lastError" TEXT,
    "nextAttemptAt" TIMESTAMP(3),
    "lockedBy" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "finalReport" TEXT,
    "createdBy" TEXT NOT NULL DEFAULT 'owner',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "AiTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiTaskDependency" (
    "taskId" TEXT NOT NULL,
    "dependsOnId" TEXT NOT NULL,

    CONSTRAINT "AiTaskDependency_pkey" PRIMARY KEY ("taskId","dependsOnId")
);

-- CreateTable
CREATE TABLE "AiTaskMessage" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "fromAgentId" TEXT NOT NULL,
    "toAgentId" TEXT,
    "type" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "evidenceIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiTaskMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiToolCall" (
    "id" TEXT NOT NULL,
    "taskId" TEXT,
    "agentId" TEXT NOT NULL,
    "tool" TEXT NOT NULL,
    "input" JSONB,
    "outputHash" TEXT,
    "durationMs" INTEGER,
    "ok" BOOLEAN NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiToolCall_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiEvidence" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiEvidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiVerification" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "verifierAgentId" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiVerification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiApprovalRequest" (
    "id" TEXT NOT NULL,
    "taskId" TEXT,
    "requestedByAgentId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "level" TEXT NOT NULL DEFAULT 'L3',
    "reason" TEXT NOT NULL,
    "expectedOutcome" TEXT,
    "risk" TEXT NOT NULL,
    "financialImpactInr" INTEGER,
    "evidenceIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "AiApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiApprovalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiApprovalDecision" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "decidedById" TEXT NOT NULL,
    "totpVerified" BOOLEAN NOT NULL,
    "note" TEXT,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiApprovalDecision_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiPolicy" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "actionType" TEXT NOT NULL,
    "limits" JSONB NOT NULL,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "validUntil" TIMESTAMP(3),
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiMemoryFact" (
    "id" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "status" "AiMemoryStatus" NOT NULL DEFAULT 'PROPOSED',
    "source" TEXT NOT NULL,
    "ownerId" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "validFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "supersededById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiMemoryFact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiReport" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "metrics" JSONB,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AiReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiMetricDaily" (
    "day" TEXT NOT NULL,
    "orders" INTEGER,
    "gmvInr" INTEGER,
    "revenueInr" INTEGER,
    "refundsInr" INTEGER,
    "paymentSuccessPct" DOUBLE PRECISION,
    "uptimePct" DOUBLE PRECISION,
    "liveProducts" INTEGER,
    "activeSellers" INTEGER,
    "openTickets" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiMetricDaily_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "AiAlertRule" (
    "id" TEXT NOT NULL,
    "metric" TEXT NOT NULL,
    "comparator" TEXT NOT NULL,
    "threshold" DOUBLE PRECISION NOT NULL,
    "severity" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiAlertRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiAlert" (
    "id" TEXT NOT NULL,
    "ruleId" TEXT,
    "severity" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "AiAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiUsage" (
    "id" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "costUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "AiUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiAuditEvent" (
    "seq" INTEGER NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "entity" TEXT,
    "entityId" TEXT,
    "data" JSONB,
    "prevHash" TEXT NOT NULL,
    "hash" TEXT NOT NULL,

    CONSTRAINT "AiAuditEvent_pkey" PRIMARY KEY ("seq")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiDepartment_code_key" ON "AiDepartment"("code");

-- CreateIndex
CREATE INDEX "AiAgent_departmentId_idx" ON "AiAgent"("departmentId");

-- CreateIndex
CREATE INDEX "AiProject_status_createdAt_idx" ON "AiProject"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AiTask_number_key" ON "AiTask"("number");

-- CreateIndex
CREATE UNIQUE INDEX "AiTask_dedupeKey_key" ON "AiTask"("dedupeKey");

-- CreateIndex
CREATE INDEX "AiTask_status_priority_deadline_idx" ON "AiTask"("status", "priority", "deadline");

-- CreateIndex
CREATE INDEX "AiTask_agentId_status_idx" ON "AiTask"("agentId", "status");

-- CreateIndex
CREATE INDEX "AiTask_projectId_idx" ON "AiTask"("projectId");

-- CreateIndex
CREATE INDEX "AiTaskDependency_dependsOnId_idx" ON "AiTaskDependency"("dependsOnId");

-- CreateIndex
CREATE INDEX "AiTaskMessage_taskId_createdAt_idx" ON "AiTaskMessage"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "AiToolCall_taskId_idx" ON "AiToolCall"("taskId");

-- CreateIndex
CREATE INDEX "AiToolCall_agentId_createdAt_idx" ON "AiToolCall"("agentId", "createdAt");

-- CreateIndex
CREATE INDEX "AiEvidence_taskId_idx" ON "AiEvidence"("taskId");

-- CreateIndex
CREATE INDEX "AiVerification_taskId_createdAt_idx" ON "AiVerification"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "AiApprovalRequest_status_createdAt_idx" ON "AiApprovalRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AiApprovalDecision_requestId_idx" ON "AiApprovalDecision"("requestId");

-- CreateIndex
CREATE UNIQUE INDEX "AiPolicy_name_key" ON "AiPolicy"("name");

-- CreateIndex
CREATE INDEX "AiMemoryFact_domain_status_idx" ON "AiMemoryFact"("domain", "status");

-- CreateIndex
CREATE INDEX "AiMemoryFact_key_idx" ON "AiMemoryFact"("key");

-- CreateIndex
CREATE INDEX "AiReport_createdAt_idx" ON "AiReport"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AiReport_kind_period_key" ON "AiReport"("kind", "period");

-- CreateIndex
CREATE INDEX "AiAlert_status_createdAt_idx" ON "AiAlert"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AiUsage_day_agentId_model_key" ON "AiUsage"("day", "agentId", "model");

-- CreateIndex
CREATE UNIQUE INDEX "AiAuditEvent_hash_key" ON "AiAuditEvent"("hash");

-- AddForeignKey
ALTER TABLE "AiAgent" ADD CONSTRAINT "AiAgent_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "AiDepartment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiTask" ADD CONSTRAINT "AiTask_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "AiProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiTask" ADD CONSTRAINT "AiTask_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "AiAgent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiTaskDependency" ADD CONSTRAINT "AiTaskDependency_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AiTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiTaskDependency" ADD CONSTRAINT "AiTaskDependency_dependsOnId_fkey" FOREIGN KEY ("dependsOnId") REFERENCES "AiTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiTaskMessage" ADD CONSTRAINT "AiTaskMessage_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AiTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiToolCall" ADD CONSTRAINT "AiToolCall_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AiTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiEvidence" ADD CONSTRAINT "AiEvidence_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AiTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiVerification" ADD CONSTRAINT "AiVerification_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AiTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiApprovalRequest" ADD CONSTRAINT "AiApprovalRequest_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "AiTask"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiApprovalDecision" ADD CONSTRAINT "AiApprovalDecision_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "AiApprovalRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AiAlert" ADD CONSTRAINT "AiAlert_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "AiAlertRule"("id") ON DELETE SET NULL ON UPDATE CASCADE;
