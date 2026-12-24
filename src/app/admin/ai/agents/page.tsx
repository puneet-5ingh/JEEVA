import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { AiOpsNav, isMissingTableError, Panel } from "@/components/admin/ai/AiOpsShell";
import { SyncRegistryButton } from "@/components/admin/ai/AiOpsActions";
import { agentConfigHash, AI_AGENTS, AI_DEPARTMENTS, type AgentConfig } from "@/lib/ai-ops/registry";
import { AI_TOOLS, isAiToolId } from "@/lib/ai-ops/registry/tools";

export const metadata = { title: "AI Agents" };
export const dynamic = "force-dynamic";

function syncBadge(agent: AgentConfig, hashes: Map<string, string> | null) {
  if (!hashes) return <span className="text-[#8A8A8A]">No DB</span>;
  const stored = hashes.get(agent.id);
  if (!stored) return <span className="text-warn">Needs sync</span>;
  return stored === agentConfigHash(agent) ? <span className="text-ok">Synced</span> : <span className="text-warn">Changed</span>;
}

function AgentRow({ agent, hashes }: { agent: AgentConfig; hashes: Map<string, string> | null }) {
  return (
    <details className="border border-black/10 bg-[#EFEFEF] p-3">
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 text-sm">
        <span><span className="text-[#0A0A0A]">{agent.name}</span> <span className="text-xs text-[#8A8A8A]">· {agent.kind === "DIRECTOR" ? "Director" : agent.kind === "CEO" ? "CEO" : "Specialist"} · {agent.maxLevel}</span></span>
        <span className="text-xs">{syncBadge(agent, hashes)}</span>
      </summary>
      <div className="mt-3 space-y-2 text-xs text-[#333333]">
        <p>{agent.focus}</p>
        <p className="text-[#8A8A8A]">ID: {agent.id} · Model: {agent.model} · Schedule: {agent.schedule} · Budget: {agent.maxTokens.toLocaleString("en-IN")} tokens, {agent.maxToolCalls} tool calls</p>
        <p className="text-[#5C5C5C]">Tools:</p>
        <ul className="flex flex-wrap gap-1">
          {agent.tools.map((tool) => <li key={tool} title={isAiToolId(tool) ? AI_TOOLS[tool].label : tool} className="border border-[#0A0A0A]/25 px-2 py-0.5 text-[11px] text-[#0A0A0A]">{tool}</li>)}
        </ul>
        <p className="text-[#8A8A8A]">Data: {agent.dataScopes.join(", ") || "—"} · Memory read: {agent.memoryRead.join(", ")}</p>
      </div>
    </details>
  );
}

export default async function AiAgentsPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fai%2Fagents");
  let hashes: Map<string, string> | null = null;
  try {
    hashes = new Map((await db.aiAgent.findMany({ select: { id: true, configHash: true } })).map((a) => [a.id, a.configHash]));
  } catch (error) {
    if (!isMissingTableError(error)) throw error;
  }
  return (
    <main className="mx-auto max-w-[1600px] space-y-6 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="JEEVA · AI Corporate OS" title="Departments and AI employees" description="JEEVA BOSS, 16 directors and 123 specialists. Each agent's tools, level and budget are fixed in code; changes go through a PR and owner approval." actions={hashes ? <SyncRegistryButton /> : undefined} />
      <AiOpsNav active="agents" />
      <div className="grid gap-6 lg:grid-cols-2">
        {AI_DEPARTMENTS.map((dept) => {
          const members = AI_AGENTS.filter((a) => a.departmentId === dept.id);
          return (
            <Panel key={dept.id} title={`${dept.code} · ${dept.name}`} actions={<span className="text-[10px] uppercase tracking-[0.14em] text-[#0A0A0A]">Phase {dept.phase} · max {dept.maxLevel} · {members.length} agents</span>}>
              <p className="mb-3 text-sm text-[#5C5C5C]">{dept.charter}</p>
              <div className="space-y-2">
                {members.map((agent) => <AgentRow key={agent.id} agent={agent} hashes={hashes} />)}
              </div>
            </Panel>
          );
        })}
      </div>
    </main>
  );
}
