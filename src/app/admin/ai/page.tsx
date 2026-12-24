import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { AiOpsNav, isMissingTableError, istTime, NotReady, Panel, Stat } from "@/components/admin/ai/AiOpsShell";
import { PauseToggle, SyncRegistryButton } from "@/components/admin/ai/AiOpsActions";
import { checkAiAuditChain } from "@/lib/ai-ops/audit";
import { expirePendingApprovals } from "@/lib/ai-ops/approvals";
import { agentConfigHash, AI_AGENTS, registryStats } from "@/lib/ai-ops/registry";
import { getAiOpsSettings, workerEnabled } from "@/lib/ai-ops/settings";
import { STATUS_LABELS, TASK_STATUSES } from "@/lib/ai-ops/task-state";

export const metadata = { title: "AI Command Center" };
export const dynamic = "force-dynamic";

const inr = (value: number | null | undefined) => (value === null || value === undefined ? "—" : `₹${value.toLocaleString("en-IN")}`);
const pct = (value: number | null | undefined) => (value === null || value === undefined ? "—" : `${value.toFixed(1)}%`);

async function load() {
  await expirePendingApprovals();
  const [settings, statusRows, pendingApprovals, dbAgents, metric, openAlerts, memoryCount, facts, audit, chain] = await Promise.all([
    getAiOpsSettings(),
    db.aiTask.groupBy({ by: ["status"], _count: { _all: true } }),
    db.aiApprovalRequest.count({ where: { status: "PENDING" } }),
    db.aiAgent.findMany({ select: { id: true, configHash: true } }),
    db.aiMetricDaily.findFirst({ orderBy: { day: "desc" } }),
    db.aiAlert.count({ where: { status: "OPEN" } }),
    db.aiMemoryFact.count(),
    db.aiMemoryFact.findMany({ orderBy: { updatedAt: "desc" }, take: 6, select: { id: true, domain: true, value: true, status: true, source: true } }),
    db.aiAuditEvent.findMany({ orderBy: { seq: "desc" }, take: 8 }),
    checkAiAuditChain(),
  ]);
  const hashes = new Map(dbAgents.map((a) => [a.id, a.configHash]));
  const outOfSync = AI_AGENTS.filter((a) => hashes.get(a.id) !== agentConfigHash(a)).length;
  const counts = new Map(statusRows.map((r) => [r.status, r._count._all]));
  return { settings, counts, pendingApprovals, synced: dbAgents.length, outOfSync, metric, openAlerts, memoryCount, facts, audit, chain };
}

export default async function AiCommandCenterPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fai");
  let data: Awaited<ReturnType<typeof load>> | null = null;
  try {
    data = await load();
  } catch (error) {
    if (!isMissingTableError(error)) throw error;
  }
  const stats = registryStats();
  return (
    <main className="mx-auto max-w-[1600px] space-y-6 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="JEEVA · AI Corporate OS" title="AI Command Center" description="Control room for JEEVA BOSS, 16 departments and their AI employees. Phase 1: the foundation is ready; agents do not work on their own yet (the worker arrives in Phase 2)." actions={data ? <PauseToggle paused={data.settings.paused} /> : undefined} />
      <AiOpsNav active="overview" />
      {!data ? <NotReady /> : (
        <>
          <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${data.settings.paused ? "border-red-500/40 bg-[#1a0c0c] text-red-100" : "border-[#B99A68]/30 bg-[#17140F] text-[#E7DCCB]"}`}>
            <span>
              {data.settings.paused ? `AI Ops is paused (since ${istTime(data.settings.pausedAt ? new Date(data.settings.pausedAt) : null)}). The worker will not start any new task.` : "AI Ops is not paused."}
              {" "}Worker: {workerEnabled() ? "on" : "off (arrives in Phase 2)"}.
            </span>
            <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Phase 1 · foundation</span>
          </section>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Stat label="Orders (day)" value={data.metric?.orders ?? "—"} hint={data.metric ? data.metric.day : "Filled from Phase 2"} />
            <Stat label="GMV" value={inr(data.metric?.gmvInr)} />
            <Stat label="JEEVA revenue" value={inr(data.metric?.revenueInr)} />
            <Stat label="Payment success" value={pct(data.metric?.paymentSuccessPct)} />
            <Stat label="Site uptime" value={pct(data.metric?.uptimePct)} />
            <Stat label="Open alerts" value={data.openAlerts} />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="AI workforce" actions={<SyncRegistryButton />}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Departments" value={stats.departments} />
                <Stat label="Directors" value={stats.directors} />
                <Stat label="Specialists" value={stats.specialists} />
                <Stat label="Synced to DB" value={`${data.synced}/${stats.total}`} hint={data.outOfSync ? `${data.outOfSync} need sync` : "All synced"} />
              </div>
              <p className="mt-3 text-xs text-[#A7A198]">The registry lives in code and changes only through a reviewed PR. Sync only copies it; it never switches an agent on.</p>
            </Panel>
            <Panel title="Task board">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {TASK_STATUSES.map((status) => (
                  <div key={status} className="border border-white/10 bg-[#0d0d0d] px-3 py-2">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-[#A7A198]">{STATUS_LABELS[status]}</p>
                    <p className="font-display text-lg">{data.counts.get(status) ?? 0}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-sm text-[#E7DCCB]">Pending approvals: <strong>{data.pendingApprovals}</strong></p>
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Audit chain">
              <p className={`mb-3 text-sm ${data.chain.ok ? "text-emerald-200" : "text-red-200"}`}>
                {data.chain.ok ? `Chain intact: ${data.chain.count} events, no tampering.` : `Chain broken at seq ${data.chain.brokenAtSeq}: ${data.chain.reason}`}
              </p>
              <ul className="divide-y divide-white/5 text-sm">
                {data.audit.length === 0 && <li className="py-2 text-[#A7A198]">No events yet.</li>}
                {data.audit.map((e) => (
                  <li key={e.seq} className="flex flex-wrap justify-between gap-2 py-2">
                    <span><span className="text-[#B99A68]">#{e.seq}</span> {e.event} <span className="text-[#7d776e]">· {e.actor}</span></span>
                    <span className="text-xs text-[#7d776e]">{istTime(e.at)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title={`Company memory (${data.memoryCount})`}>
              <ul className="space-y-2 text-sm">
                {data.facts.length === 0 && <li className="text-[#A7A198]">No facts yet. Run npm run ai:import-memory to import the team files.</li>}
                {data.facts.map((f) => (
                  <li key={f.id} className="border border-white/10 bg-[#0d0d0d] p-3">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-[#B99A68]">{f.domain} · {f.status}</p>
                    <p className="mt-1 line-clamp-2 text-[#E7DCCB]">{f.value}</p>
                    <p className="mt-1 text-xs text-[#7d776e]">{f.source}</p>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </>
      )}
    </main>
  );
}
