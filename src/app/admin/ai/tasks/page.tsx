import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { AiOpsNav, isMissingTableError, istTime, NotReady, Panel } from "@/components/admin/ai/AiOpsShell";
import { TaskActionButtons, TaskCreateForm, type AgentOption } from "@/components/admin/ai/AiOpsActions";
import { PRIORITY_LABELS, STATUS_LABELS, taskLabel, type TaskStatus } from "@/lib/ai-ops/task-state";

export const metadata = { title: "AI Task Board" };
export const dynamic = "force-dynamic";

const COLUMNS: { title: string; statuses: TaskStatus[] }[] = [
  { title: "Queued", statuses: ["QUEUED", "BLOCKED"] },
  { title: "In progress", statuses: ["RUNNING", "WAITING_APPROVAL"] },
  { title: "Review", statuses: ["REVIEW", "VERIFIED"] },
  { title: "Done", statuses: ["DONE"] },
  { title: "Failed / Escalated", statuses: ["FAILED", "ESCALATED", "CANCELLED"] },
];

async function load() {
  const [tasks, agents] = await Promise.all([
    db.aiTask.findMany({
      orderBy: [{ priority: "asc" }, { createdAt: "desc" }],
      take: 300,
      include: { agent: { select: { name: true, department: { select: { name: true } } } }, _count: { select: { evidence: true } } },
    }),
    db.aiAgent.findMany({ select: { id: true, name: true, kind: true, maxLevel: true, department: { select: { code: true, name: true } } } }),
  ]);
  const kindOrder: Record<string, number> = { CEO: 0, DIRECTOR: 1, SPECIALIST: 2 };
  const options: AgentOption[] = agents
    .sort((a, b) => a.department.code.localeCompare(b.department.code) || (kindOrder[a.kind] ?? 3) - (kindOrder[b.kind] ?? 3) || a.name.localeCompare(b.name))
    .map((a) => ({ id: a.id, name: a.name, department: `${a.department.code} ${a.department.name}`, maxLevel: a.maxLevel }));
  return { tasks, options };
}

export default async function AiTaskBoardPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fai%2Ftasks");
  let data: Awaited<ReturnType<typeof load>> | null = null;
  try {
    data = await load();
  } catch (error) {
    if (!isMissingTableError(error)) throw error;
  }
  return (
    <main className="mx-auto max-w-[1600px] space-y-6 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="JEEVA · AI Corporate OS" title="Live Task Board" description="Every piece of work is a task with an ID, agent, priority, deadline and evidence. A task is Done only after evidence and verification." />
      <AiOpsNav active="tasks" />
      {!data ? <NotReady /> : (
        <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
          <Panel title="New task">
            <TaskCreateForm agents={data.options} />
            <p className="mt-3 text-xs text-[#7d776e]">In Phase 1 tasks stay queued; the Phase 2 worker will pick them up.</p>
          </Panel>
          <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-5">
            {COLUMNS.map((column) => {
              const items = data.tasks.filter((t) => column.statuses.includes(t.status as TaskStatus));
              return (
                <section key={column.title} className="min-w-0 border border-[#B99A68]/20 bg-[#111110] p-3">
                  <h2 className="mb-3 flex items-center justify-between text-xs uppercase tracking-[0.16em] text-[#B99A68]">{column.title}<span className="text-[#A7A198]">{items.length}</span></h2>
                  <ul className="space-y-2">
                    {items.length === 0 && <li className="text-xs text-[#7d776e]">Empty</li>}
                    {items.map((t) => (
                      <li key={t.id} className="border border-white/10 bg-[#0d0d0d] p-3 text-sm">
                        <p className="flex flex-wrap items-center justify-between gap-2 text-[10px] uppercase tracking-[0.12em] text-[#A7A198]">
                          <span>{taskLabel(t.number)} · {PRIORITY_LABELS[t.priority] ?? `P${t.priority}`}</span>
                          <span>{STATUS_LABELS[t.status as TaskStatus]}</span>
                        </p>
                        <p className="mt-1 text-[#F5F0E7]">{t.objective}</p>
                        <p className="mt-1 text-xs text-[#A7A198]">{t.agent.department.name} · {t.agent.name}</p>
                        <p className="mt-1 text-xs text-[#7d776e]">Created: {istTime(t.createdAt)}{t.deadline ? ` · Deadline: ${istTime(t.deadline)}` : ""} · Evidence: {t._count.evidence}</p>
                        {t.lastError && <p className="mt-1 text-xs text-red-200">{t.lastError}</p>}
                        <TaskActionButtons id={t.id} status={t.status} />
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </main>
  );
}
