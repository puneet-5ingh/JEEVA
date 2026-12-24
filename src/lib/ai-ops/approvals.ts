import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { appendAiAudit } from "./audit";
import { canonicalJson } from "./canonical";
import { AiOpsError } from "./errors";
import { AI_ACTIONS, APPROVAL_TTL_HOURS, approvalPayloadHash, isAiActionId } from "./levels";

export type ApprovalDecisionValue = "APPROVED" | "REJECTED" | "CHANGES_REQUESTED";

export async function createApprovalRequest(input: {
  action: string;
  payload: unknown;
  reason: string;
  risk: string;
  expectedOutcome?: string | null;
  financialImpactInr?: number | null;
  requestedByAgentId: string;
  departmentId: string;
  taskId?: string | null;
  evidenceIds?: string[];
}, actor: string) {
  if (!isAiActionId(input.action)) throw new AiOpsError("Ye action catalog mein nahi hai.", 400);
  const level = AI_ACTIONS[input.action].level;
  if (level === "NEVER") throw new AiOpsError("Ye kaam AI system mein kabhi nahi ho sakta.", 400);
  if (level === "L1") throw new AiOpsError("L1 kaam ko approval nahi chahiye.", 400);
  const payload = JSON.parse(canonicalJson(input.payload ?? {})) as Prisma.InputJsonValue;
  const request = await db.aiApprovalRequest.create({
    data: {
      taskId: input.taskId ?? null, requestedByAgentId: input.requestedByAgentId, departmentId: input.departmentId,
      action: input.action, payload, payloadHash: approvalPayloadHash(input.action, payload), level,
      reason: input.reason, expectedOutcome: input.expectedOutcome ?? null, risk: input.risk,
      financialImpactInr: input.financialImpactInr ?? null, evidenceIds: input.evidenceIds ?? [],
      expiresAt: new Date(Date.now() + APPROVAL_TTL_HOURS * 3_600_000),
    },
  });
  await appendAiAudit({ actor, event: "approval.requested", entity: "AiApprovalRequest", entityId: request.id, data: { action: request.action, level, payloadHash: request.payloadHash } });
  return request;
}

/** Record the owner's decision. Call only after a fresh 2FA step-up succeeded. */
export async function decideApproval(input: { requestId: string; decision: ApprovalDecisionValue; note?: string | null; ownerId: string }) {
  const now = new Date();
  const request = await db.$transaction(async (tx) => {
    const found = await tx.aiApprovalRequest.findUnique({ where: { id: input.requestId } });
    if (!found) throw new AiOpsError("Approval request nahi mili.", 404);
    if (found.status !== "PENDING") throw new AiOpsError("Is request par faisla pehle ho chuka hai.", 409);
    if (found.expiresAt.getTime() <= now.getTime()) {
      await tx.aiApprovalRequest.update({ where: { id: found.id }, data: { status: "EXPIRED" } });
      throw new AiOpsError("Ye request expire ho chuki hai.", 409);
    }
    if (found.payloadHash !== approvalPayloadHash(found.action, found.payload)) throw new AiOpsError("Payload ka hash match nahi hua. Request reject karo.", 409);
    const updated = await tx.aiApprovalRequest.updateMany({ where: { id: found.id, status: "PENDING" }, data: { status: input.decision } });
    if (updated.count !== 1) throw new AiOpsError("Request beech mein badal gayi.", 409);
    await tx.aiApprovalDecision.create({ data: { requestId: found.id, decision: input.decision, decidedById: input.ownerId, totpVerified: true, note: input.note?.slice(0, 1000) || null } });
    return found;
  });
  await appendAiAudit({ actor: `owner:${input.ownerId}`, event: "approval.decided", entity: "AiApprovalRequest", entityId: request.id, data: { decision: input.decision, action: request.action, payloadHash: request.payloadHash } });
  return request;
}

export async function expirePendingApprovals(now = new Date()): Promise<number> {
  const result = await db.aiApprovalRequest.updateMany({ where: { status: "PENDING", expiresAt: { lte: now } }, data: { status: "EXPIRED" } });
  return result.count;
}

/**
 * Executor (Phase 2) stamps an approval as used exactly once, right before acting.
 * Only usedAt changes: the worker's DB role may update that one column, never the status.
 */
export async function markApprovalUsed(requestId: string): Promise<boolean> {
  const result = await db.aiApprovalRequest.updateMany({ where: { id: requestId, status: "APPROVED", usedAt: null }, data: { usedAt: new Date() } });
  return result.count === 1;
}
