import { canonicalJson, sha256Hex } from "./canonical";

/**
 * Tamper-evident audit chain. Each event's hash covers the previous event's
 * hash, so changing or deleting any old event breaks every hash after it.
 */
export const GENESIS_HASH = "0".repeat(64);

export type AuditEventInput = {
  seq: number;
  at: Date;
  actor: string;
  event: string;
  entity: string | null;
  entityId: string | null;
  data: unknown;
};

export type StoredAuditEvent = AuditEventInput & { prevHash: string; hash: string };

export function auditHash(prevHash: string, event: AuditEventInput): string {
  return sha256Hex([
    prevHash,
    String(event.seq),
    event.at.toISOString(),
    event.actor,
    event.event,
    event.entity ?? "",
    event.entityId ?? "",
    canonicalJson(event.data ?? null),
  ].join("|"));
}

export type ChainCheck = { ok: true; count: number } | { ok: false; count: number; brokenAtSeq: number; reason: string };

export function verifyAuditChain(events: readonly StoredAuditEvent[]): ChainCheck {
  const sorted = [...events].sort((a, b) => a.seq - b.seq);
  let prev = GENESIS_HASH;
  let expectedSeq = 1;
  for (const event of sorted) {
    if (event.seq !== expectedSeq) return { ok: false, count: events.length, brokenAtSeq: event.seq, reason: `Seq ${expectedSeq} gayab hai.` };
    if (event.prevHash !== prev) return { ok: false, count: events.length, brokenAtSeq: event.seq, reason: "Pichle event ka hash match nahi hua." };
    if (auditHash(prev, event) !== event.hash) return { ok: false, count: events.length, brokenAtSeq: event.seq, reason: "Event ka data badla gaya hai." };
    prev = event.hash;
    expectedSeq += 1;
  }
  return { ok: true, count: events.length };
}
