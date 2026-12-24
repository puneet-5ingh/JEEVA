import { db } from "@/lib/db";
import { appendAiAudit } from "./audit";
import { agentConfigHash, AI_AGENTS, AI_DEPARTMENTS, validateRegistry } from "./registry";

export type RegistrySyncResult = { departments: number; created: number; updated: number; unchanged: number; orphans: string[] };

/**
 * Copies the code registry into AiDepartment / AiAgent. Never deletes: an agent
 * removed from code stays in the DB (its task history needs it) and is reported
 * as an orphan. `enabled` is never switched on here.
 */
export async function syncAiRegistry(actor: string): Promise<RegistrySyncResult> {
  const errors = validateRegistry();
  if (errors.length) throw new Error(`Registry invalid: ${errors.slice(0, 5).join(" | ")}`);
  const result = await db.$transaction(async (tx) => {
    for (const dept of AI_DEPARTMENTS) {
      await tx.aiDepartment.upsert({
        where: { id: dept.id },
        create: { id: dept.id, code: dept.code, name: dept.name, directorAgentId: dept.directorAgentId, maxLevel: dept.maxLevel, phase: dept.phase },
        update: { code: dept.code, name: dept.name, directorAgentId: dept.directorAgentId, maxLevel: dept.maxLevel, phase: dept.phase },
      });
    }
    const existing = new Map((await tx.aiAgent.findMany({ select: { id: true, configHash: true } })).map((a) => [a.id, a.configHash]));
    let created = 0;
    let updated = 0;
    let unchanged = 0;
    for (const agent of AI_AGENTS) {
      const configHash = agentConfigHash(agent);
      const data = {
        departmentId: agent.departmentId, name: agent.name, kind: agent.kind, reportsTo: agent.reportsTo, model: agent.model,
        focus: agent.focus, instructions: agent.instructions, tools: agent.tools, dataScopes: agent.dataScopes,
        memoryRead: agent.memoryRead, memoryWrite: agent.memoryWrite, maxLevel: agent.maxLevel, maxTokens: agent.maxTokens,
        maxToolCalls: agent.maxToolCalls, schedule: agent.schedule, configHash, syncedAt: new Date(),
      };
      const previous = existing.get(agent.id);
      if (previous === undefined) {
        await tx.aiAgent.create({ data: { id: agent.id, ...data } });
        created += 1;
      } else if (previous !== configHash) {
        await tx.aiAgent.update({ where: { id: agent.id }, data });
        updated += 1;
      } else {
        unchanged += 1;
      }
      existing.delete(agent.id);
    }
    return { departments: AI_DEPARTMENTS.length, created, updated, unchanged, orphans: [...existing.keys()] };
  }, { timeout: 60_000 });
  await appendAiAudit({ actor, event: "registry.synced", entity: "AiAgent", data: { created: result.created, updated: result.updated, unchanged: result.unchanged, orphans: result.orphans.length } });
  return result;
}
