import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { canonicalJson } from "./canonical";
import { auditHash, GENESIS_HASH, verifyAuditChain, type ChainCheck } from "./audit-chain";

/** Append one event to the hash-chained AI audit log. Retries if two writers race for the same seq. */
export async function appendAiAudit(input: { actor: string; event: string; entity?: string | null; entityId?: string | null; data?: unknown }) {
  const data = input.data === undefined ? null : (JSON.parse(canonicalJson(input.data)) as unknown);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const last = await db.aiAuditEvent.findFirst({ orderBy: { seq: "desc" }, select: { seq: true, hash: true } });
    const seq = (last?.seq ?? 0) + 1;
    const prevHash = last?.hash ?? GENESIS_HASH;
    const at = new Date();
    const event = { seq, at, actor: input.actor, event: input.event, entity: input.entity ?? null, entityId: input.entityId ?? null, data };
    const hash = auditHash(prevHash, event);
    try {
      return await db.aiAuditEvent.create({
        data: {
          seq, at, actor: event.actor, event: event.event, entity: event.entity, entityId: event.entityId,
          data: data === null ? Prisma.JsonNull : (data as Prisma.InputJsonValue),
          prevHash, hash,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") continue;
      throw error;
    }
  }
  throw new Error("AI audit log is busy. Try again.");
}

/** Re-checks the whole chain (fine for Phase 1 volumes; windowed checks come later). */
export async function checkAiAuditChain(limit = 20000): Promise<ChainCheck> {
  const events = await db.aiAuditEvent.findMany({ orderBy: { seq: "asc" }, take: limit });
  return verifyAuditChain(events.map((e) => ({ seq: e.seq, at: e.at, actor: e.actor, event: e.event, entity: e.entity, entityId: e.entityId, data: e.data, prevHash: e.prevHash, hash: e.hash })));
}
