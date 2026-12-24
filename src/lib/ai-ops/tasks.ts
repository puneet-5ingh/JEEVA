import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { appendAiAudit } from "./audit";
import { AiOpsError } from "./errors";
import { isLevel, LEVEL_RANK } from "./levels";
import { canTransition, nextRetryAt, type TaskStatus } from "./task-state";

export const CreateTaskSchema = z.object({
  agentId: z.string().trim().min(3).max(80),
  objective: z.string().trim().min(5, "Objective needs at least 5 characters.").max(300),
  instructions: z.string().trim().max(4000).default(""),
  priority: z.number().int().min(0).max(3).default(2),
  deadline: z.string().trim().nullable().optional(),
  approvalLevel: z.enum(["L1", "L2", "L3"]).default("L1"),
  dedupeKey: z.string().trim().min(3).max(200).nullable().optional(),
  projectId: z.string().trim().nullable().optional(),
});

export type CreateTaskInput = z.input<typeof CreateTaskSchema>;

function parseDeadline(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new AiOpsError("The deadline date is invalid.", 400);
  return date;
}

/** Create a task. Same dedupeKey twice returns the first task instead of a duplicate. */
export async function createAiTask(raw: CreateTaskInput, createdBy: string) {
  const input = CreateTaskSchema.parse(raw);
  const agent = await db.aiAgent.findUnique({ where: { id: input.agentId }, select: { id: true, departmentId: true, maxLevel: true } });
  if (!agent) throw new AiOpsError("This agent is not in the database. Sync the registry first.", 409);
  if (!isLevel(agent.maxLevel) || LEVEL_RANK[input.approvalLevel] > LEVEL_RANK[agent.maxLevel]) {
    throw new AiOpsError(`This agent can only take work up to ${agent.maxLevel}.`, 400);
  }
  const dedupeKey = input.dedupeKey || null;
  if (dedupeKey) {
    const existing = await db.aiTask.findUnique({ where: { dedupeKey } });
    if (existing) return { task: existing, deduped: true as const };
  }
  try {
    const task = await db.aiTask.create({
      data: {
        agentId: agent.id, departmentId: agent.departmentId, objective: input.objective, instructions: input.instructions,
        priority: input.priority, deadline: parseDeadline(input.deadline), approvalLevel: input.approvalLevel,
        dedupeKey, projectId: input.projectId || null, createdBy,
      },
    });
    await appendAiAudit({ actor: createdBy, event: "task.created", entity: "AiTask", entityId: task.id, data: { number: task.number, agentId: task.agentId, objective: task.objective, priority: task.priority } });
    return { task, deduped: false as const };
  } catch (error) {
    if (dedupeKey && error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await db.aiTask.findUnique({ where: { dedupeKey } });
      if (existing) return { task: existing, deduped: true as const };
    }
    throw error;
  }
}

/** Move a task to another state, enforcing the state machine. Optimistic: fails if someone else moved it first. */
export async function transitionAiTask(id: string, to: TaskStatus, actor: string, note?: string | null) {
  const task = await db.aiTask.findUnique({
    where: { id },
    include: {
      _count: { select: { evidence: true } },
      verifications: { orderBy: { createdAt: "desc" }, take: 1, select: { result: true } },
      dependsOn: { select: { dependsOn: { select: { status: true } } } },
    },
  });
  if (!task) throw new AiOpsError("Task not found.", 404);
  const from = task.status as TaskStatus;
  const check = canTransition(from, to, {
    attempts: task.attempts,
    maxAttempts: task.maxAttempts,
    hasPassingVerification: task.verifications[0]?.result === "PASS",
    evidenceCount: task._count.evidence,
    dependenciesVerified: task.dependsOn.every((d) => d.dependsOn.status === "VERIFIED" || d.dependsOn.status === "DONE"),
  });
  if (!check.ok) throw new AiOpsError(check.reason, 409);
  const now = new Date();
  const data: Prisma.AiTaskUpdateManyMutationInput = { status: to };
  if (to === "DONE" || to === "CANCELLED") data.finishedAt = now;
  if (to === "FAILED") {
    data.nextAttemptAt = nextRetryAt(task.attempts, now);
    data.lastError = note?.slice(0, 2000) ?? task.lastError;
  }
  if (to === "QUEUED" || to === "CANCELLED" || to === "FAILED" || to === "ESCALATED") {
    data.lockedBy = null;
    data.leaseUntil = null;
  }
  const updated = await db.aiTask.updateMany({ where: { id, status: task.status }, data });
  if (updated.count !== 1) throw new AiOpsError("The task changed in the meantime. Refresh the page.", 409);
  await appendAiAudit({ actor, event: "task.status_changed", entity: "AiTask", entityId: id, data: { from, to, note: note ?? null } });
  return { from, to };
}

/** Worker claim (Phase 2): only a QUEUED task without a live lease. */
export async function claimAiTask(taskId: string, workerId: string, leaseMs: number, now = new Date()): Promise<boolean> {
  const result = await db.aiTask.updateMany({
    where: { id: taskId, status: "QUEUED", OR: [{ lockedBy: null }, { leaseUntil: null }, { leaseUntil: { lte: now } }] },
    data: { status: "RUNNING", lockedBy: workerId, leaseUntil: new Date(now.getTime() + leaseMs), attempts: { increment: 1 }, startedAt: now },
  });
  return result.count === 1;
}
