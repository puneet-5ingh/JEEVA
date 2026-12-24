/**
 * Task state machine. A task reaches DONE only through REVIEW -> VERIFIED with a
 * PASS verification and at least one piece of evidence. Failures retry up to
 * maxAttempts (1, 5, 15 minutes apart), then escalate. Never a fake "done".
 */
export const TASK_STATUSES = ["QUEUED", "BLOCKED", "RUNNING", "WAITING_APPROVAL", "REVIEW", "VERIFIED", "DONE", "FAILED", "ESCALATED", "CANCELLED"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const TERMINAL_STATUSES: readonly TaskStatus[] = ["DONE", "CANCELLED"];

const TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  QUEUED: ["RUNNING", "BLOCKED", "CANCELLED"],
  BLOCKED: ["QUEUED", "CANCELLED"],
  RUNNING: ["REVIEW", "WAITING_APPROVAL", "FAILED", "CANCELLED"],
  WAITING_APPROVAL: ["RUNNING", "CANCELLED"],
  REVIEW: ["VERIFIED", "FAILED"],
  VERIFIED: ["DONE"],
  DONE: [],
  FAILED: ["QUEUED", "ESCALATED"],
  ESCALATED: ["QUEUED", "CANCELLED"],
  CANCELLED: [],
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  QUEUED: "Line mein",
  BLOCKED: "Ruka hua",
  RUNNING: "Chal raha",
  WAITING_APPROVAL: "Approval ka intezaar",
  REVIEW: "Review",
  VERIFIED: "Verified",
  DONE: "Done",
  FAILED: "Fail",
  ESCALATED: "Escalated",
  CANCELLED: "Cancelled",
};

export function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}

export type TransitionContext = {
  attempts: number;
  maxAttempts: number;
  hasPassingVerification: boolean;
  evidenceCount: number;
  dependenciesVerified: boolean;
};

export function allowedNext(from: TaskStatus): readonly TaskStatus[] {
  return TRANSITIONS[from];
}

export function canTransition(from: TaskStatus, to: TaskStatus, ctx: TransitionContext): { ok: true } | { ok: false; reason: string } {
  if (!TRANSITIONS[from].includes(to)) return { ok: false, reason: `${STATUS_LABELS[from]} se ${STATUS_LABELS[to]} par nahi ja sakte.` };
  if ((to === "RUNNING" && from === "QUEUED") || (from === "BLOCKED" && to === "QUEUED")) {
    if (!ctx.dependenciesVerified) return { ok: false, reason: "Pichle (dependency) tasks abhi verify nahi hue." };
  }
  if (to === "VERIFIED" && !ctx.hasPassingVerification) return { ok: false, reason: "PASS verification ke bina Verified nahi ho sakta." };
  if (to === "DONE" && (!ctx.hasPassingVerification || ctx.evidenceCount < 1)) return { ok: false, reason: "Done ke liye evidence aur PASS verification dono chahiye." };
  if (from === "FAILED" && to === "QUEUED" && ctx.attempts >= ctx.maxAttempts) return { ok: false, reason: "Retry khatam ho gaye; task ko escalate karo." };
  return { ok: true };
}

export const RETRY_BACKOFF_MINUTES = [1, 5, 15] as const;

/** When a failed task may run again, after `attempts` tries so far. */
export function nextRetryAt(attempts: number, now: Date): Date {
  const index = Math.min(Math.max(attempts, 1), RETRY_BACKOFF_MINUTES.length) - 1;
  const minutes = RETRY_BACKOFF_MINUTES[index] ?? 15;
  return new Date(now.getTime() + minutes * 60_000);
}

/** A worker may claim a task only when nobody holds a live lease on it. */
export function leaseAvailable(task: { lockedBy: string | null; leaseUntil: Date | null }, now: Date): boolean {
  return !task.lockedBy || !task.leaseUntil || task.leaseUntil.getTime() <= now.getTime();
}

/** Stable key so the same scheduled job never creates two tasks, e.g. dedupeKeyFor("daily-report", "2026-12-25"). */
export function dedupeKeyFor(kind: string, ...parts: (string | number)[]): string {
  if (!/^[a-z0-9-]+$/.test(kind)) throw new Error("dedupe kind must be lowercase letters, digits or dashes");
  return [kind, ...parts.map((part) => String(part).trim().toLowerCase().replace(/\s+/g, "-"))].join(":");
}

export function taskLabel(number: number): string {
  return `T-${String(number).padStart(6, "0")}`;
}

export const PRIORITY_LABELS = ["P0", "P1", "P2", "P3"] as const;
