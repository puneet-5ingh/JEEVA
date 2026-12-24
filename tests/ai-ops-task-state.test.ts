import { describe, expect, it } from "vitest";
import { canTransition, dedupeKeyFor, leaseAvailable, nextRetryAt, taskLabel, type TransitionContext } from "@/lib/ai-ops/task-state";

const ctx = (over: Partial<TransitionContext> = {}): TransitionContext => ({ attempts: 1, maxAttempts: 3, hasPassingVerification: false, evidenceCount: 0, dependenciesVerified: true, ...over });
const now = new Date("2026-12-24T12:00:00Z");

describe("task state machine", () => {
  it("follows the normal path to DONE only with evidence and a PASS verification", () => {
    expect(canTransition("QUEUED", "RUNNING", ctx()).ok).toBe(true);
    expect(canTransition("RUNNING", "REVIEW", ctx()).ok).toBe(true);
    expect(canTransition("REVIEW", "VERIFIED", ctx()).ok).toBe(false);
    expect(canTransition("REVIEW", "VERIFIED", ctx({ hasPassingVerification: true })).ok).toBe(true);
    expect(canTransition("VERIFIED", "DONE", ctx({ hasPassingVerification: true, evidenceCount: 0 })).ok).toBe(false);
    expect(canTransition("VERIFIED", "DONE", ctx({ hasPassingVerification: true, evidenceCount: 1 })).ok).toBe(true);
  });

  it("never jumps straight to DONE", () => {
    for (const from of ["QUEUED", "RUNNING", "REVIEW", "FAILED", "ESCALATED"] as const) {
      expect(canTransition(from, "DONE", ctx({ hasPassingVerification: true, evidenceCount: 5 })).ok).toBe(false);
    }
  });

  it("does not start a task whose dependencies are not verified", () => {
    expect(canTransition("QUEUED", "RUNNING", ctx({ dependenciesVerified: false })).ok).toBe(false);
    expect(canTransition("BLOCKED", "QUEUED", ctx({ dependenciesVerified: false })).ok).toBe(false);
  });

  it("retries until maxAttempts, then must escalate", () => {
    expect(canTransition("FAILED", "QUEUED", ctx({ attempts: 2 })).ok).toBe(true);
    expect(canTransition("FAILED", "QUEUED", ctx({ attempts: 3 })).ok).toBe(false);
    expect(canTransition("FAILED", "ESCALATED", ctx({ attempts: 3 })).ok).toBe(true);
  });

  it("keeps DONE and CANCELLED final", () => {
    expect(canTransition("DONE", "QUEUED", ctx()).ok).toBe(false);
    expect(canTransition("CANCELLED", "QUEUED", ctx()).ok).toBe(false);
  });

  it("backs off 1, 5, then 15 minutes", () => {
    expect(nextRetryAt(1, now).getTime() - now.getTime()).toBe(60_000);
    expect(nextRetryAt(2, now).getTime() - now.getTime()).toBe(300_000);
    expect(nextRetryAt(3, now).getTime() - now.getTime()).toBe(900_000);
    expect(nextRetryAt(9, now).getTime() - now.getTime()).toBe(900_000);
  });

  it("lets only one worker hold a live lease", () => {
    expect(leaseAvailable({ lockedBy: null, leaseUntil: null }, now)).toBe(true);
    expect(leaseAvailable({ lockedBy: "w1", leaseUntil: new Date(now.getTime() + 1000) }, now)).toBe(false);
    expect(leaseAvailable({ lockedBy: "w1", leaseUntil: new Date(now.getTime() - 1) }, now)).toBe(true);
  });

  it("builds stable dedupe keys and task labels", () => {
    expect(dedupeKeyFor("daily-report", "2026-12-25")).toBe("daily-report:2026-12-25");
    expect(dedupeKeyFor("seller-check", "Seller XYZ")).toBe("seller-check:seller-xyz");
    expect(() => dedupeKeyFor("Bad Kind", "x")).toThrow();
    expect(taskLabel(123)).toBe("T-000123");
  });
});
