// Copy the AI agent registry (code) into the database. Safe to run again; never enables an agent.
//   npm run ai:sync
import { db } from "../../src/lib/db";
import { syncAiRegistry } from "../../src/lib/ai-ops/registry-sync";

async function main() {
  const result = await syncAiRegistry("script:ai-sync");
  console.log(`Registry synced: ${result.departments} departments, ${result.created} created, ${result.updated} updated, ${result.unchanged} unchanged.`);
  if (result.orphans.length) console.log(`Not in code any more (kept for history): ${result.orphans.join(", ")}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
