import { describe, expect, it } from "vitest";
import { auditHash, GENESIS_HASH, verifyAuditChain, type StoredAuditEvent } from "@/lib/ai-ops/audit-chain";

function chain(count: number): StoredAuditEvent[] {
  const events: StoredAuditEvent[] = [];
  let prev = GENESIS_HASH;
  for (let seq = 1; seq <= count; seq += 1) {
    const base = { seq, at: new Date(Date.UTC(2026, 11, 24, 12, 0, seq)), actor: "owner:u1", event: "task.created", entity: "AiTask", entityId: `t${seq}`, data: { n: seq, nested: { b: 2, a: 1 } } };
    const hash = auditHash(prev, base);
    events.push({ ...base, prevHash: prev, hash });
    prev = hash;
  }
  return events;
}

describe("AI audit hash chain", () => {
  it("verifies an untouched chain, in any input order", () => {
    expect(verifyAuditChain(chain(5))).toEqual({ ok: true, count: 5 });
    expect(verifyAuditChain([...chain(5)].reverse()).ok).toBe(true);
  });

  it("detects edited data", () => {
    const events = chain(5);
    events[2] = { ...events[2]!, data: { n: 999 } };
    expect(verifyAuditChain(events)).toMatchObject({ ok: false, brokenAtSeq: 3 });
  });

  it("detects a deleted event", () => {
    const events = chain(5).filter((e) => e.seq !== 3);
    expect(verifyAuditChain(events)).toMatchObject({ ok: false, brokenAtSeq: 4 });
  });

  it("detects a re-linked event", () => {
    const events = chain(4);
    events[3] = { ...events[3]!, prevHash: GENESIS_HASH };
    expect(verifyAuditChain(events).ok).toBe(false);
  });

  it("does not depend on JSON key order (Postgres JSONB reorders keys)", () => {
    const events = chain(2);
    events[0] = { ...events[0]!, data: { nested: { a: 1, b: 2 }, n: 1 } };
    expect(verifyAuditChain(events).ok).toBe(true);
  });
});
