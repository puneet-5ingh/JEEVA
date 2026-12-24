// Import the file-based team's memory (.jeeva-team) into AiMemoryFact. Safe to run again:
// a fact with the same key and source is updated, never duplicated.
//   npm run ai:import-memory
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { db } from "../../src/lib/db";
import { appendAiAudit } from "../../src/lib/ai-ops/audit";
import { parseDecisions, parseOpenIssues, playbookFact, type MemoryFactSeed } from "../../src/lib/ai-ops/memory-import";

const TEAM_DIR = path.resolve(process.cwd(), ".jeeva-team");

function read(file: string): string | null {
  const full = path.join(TEAM_DIR, file);
  return existsSync(full) ? readFileSync(full, "utf8") : null;
}

async function main() {
  if (!existsSync(TEAM_DIR)) throw new Error(`.jeeva-team folder nahi mila: ${TEAM_DIR}`);
  const facts: MemoryFactSeed[] = [];
  const decisions = read("decisions.md");
  if (decisions) facts.push(...parseDecisions(decisions));
  const issues = read("open-issues.md");
  if (issues) facts.push(...parseOpenIssues(issues));
  const rolesDir = path.join(TEAM_DIR, "roles");
  if (existsSync(rolesDir)) {
    for (const file of readdirSync(rolesDir).filter((f) => f.endsWith(".md")).sort()) {
      facts.push(playbookFact(file, readFileSync(path.join(rolesDir, file), "utf8")));
    }
  }
  let created = 0;
  let updated = 0;
  for (const fact of facts) {
    const existing = await db.aiMemoryFact.findFirst({ where: { key: fact.key, source: fact.source } });
    if (!existing) {
      await db.aiMemoryFact.create({ data: { domain: fact.domain, key: fact.key, value: fact.value, status: fact.status, source: fact.source, tags: fact.tags } });
      created += 1;
    } else if (existing.value !== fact.value || existing.status !== fact.status) {
      await db.aiMemoryFact.update({ where: { id: existing.id }, data: { value: fact.value, status: fact.status, tags: fact.tags } });
      updated += 1;
    }
  }
  await appendAiAudit({ actor: "script:ai-import-memory", event: "memory.imported", entity: "AiMemoryFact", data: { total: facts.length, created, updated } });
  console.log(`Team memory: ${facts.length} facts read, ${created} created, ${updated} updated.`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
