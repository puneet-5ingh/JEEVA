import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { AiOpsNav, isMissingTableError, istTime, NotReady, Panel } from "@/components/admin/ai/AiOpsShell";
import { ApprovalDecisionForm, TestApprovalButton } from "@/components/admin/ai/AiOpsActions";
import { expirePendingApprovals } from "@/lib/ai-ops/approvals";
import { AI_ACTIONS, isAiActionId } from "@/lib/ai-ops/levels";
import { AI_AGENTS } from "@/lib/ai-ops/registry";

export const metadata = { title: "AI Approval Center" };
export const dynamic = "force-dynamic";

const agentName = (id: string) => AI_AGENTS.find((a) => a.id === id)?.name ?? id;
const actionLabel = (action: string) => (isAiActionId(action) ? AI_ACTIONS[action].label : action);

async function load() {
  await expirePendingApprovals();
  const [pending, history] = await Promise.all([
    db.aiApprovalRequest.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" }, take: 50 }),
    db.aiApprovalRequest.findMany({ where: { status: { not: "PENDING" } }, orderBy: { updatedAt: "desc" }, take: 30, include: { decisions: { orderBy: { decidedAt: "desc" }, take: 1 } } }),
  ]);
  return { pending, history };
}

export default async function AiApprovalCenterPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fai%2Fapprovals");
  let data: Awaited<ReturnType<typeof load>> | null = null;
  try {
    data = await load();
  } catch (error) {
    if (!isMissingTableError(error)) throw error;
  }
  return (
    <main className="mx-auto max-w-[1600px] space-y-6 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="JEEVA · AI Corporate OS" title="Approval Center" description="L2/L3 kaam yahan rukte hain. Har faisle par authenticator code lagta hai. Approval ek hi exact action ke liye, ek hi baar, 24 ghante tak." actions={data ? <TestApprovalButton /> : undefined} />
      <AiOpsNav active="approvals" />
      {!data ? <NotReady /> : (
        <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
          <Panel title={`Pending (${data.pending.length})`}>
            {data.pending.length === 0 && <p className="text-sm text-[#A7A198]">Koi pending approval nahi. Flow test karna ho to upar &quot;Test request banao&quot; dabao.</p>}
            <ul className="space-y-4">
              {data.pending.map((r) => (
                <li key={r.id} className="border border-[#B99A68]/25 bg-[#0d0d0d] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">{r.level} · {r.departmentId}</p>
                      <h3 className="mt-1 font-display text-lg">{actionLabel(r.action)}</h3>
                      <p className="text-xs text-[#7d776e]">{r.action} · maanga: {agentName(r.requestedByAgentId)} · {istTime(r.createdAt)}</p>
                    </div>
                    <p className="text-xs text-amber-200">Expire: {istTime(r.expiresAt)}</p>
                  </div>
                  <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                    <div><dt className="text-xs text-[#A7A198]">Kyun</dt><dd>{r.reason}</dd></div>
                    <div><dt className="text-xs text-[#A7A198]">Kya hoga</dt><dd>{r.expectedOutcome ?? "—"}</dd></div>
                    <div><dt className="text-xs text-[#A7A198]">Risk</dt><dd>{r.risk}</dd></div>
                    <div><dt className="text-xs text-[#A7A198]">Rupaye mein asar</dt><dd>{r.financialImpactInr === null ? "—" : `₹${r.financialImpactInr.toLocaleString("en-IN")}`}</dd></div>
                  </dl>
                  <details className="mt-3 text-xs">
                    <summary className="cursor-pointer text-[#B99A68]">Exact payload aur hash dekho</summary>
                    <pre className="mt-2 overflow-x-auto bg-black/40 p-3 text-[#E7DCCB]">{JSON.stringify(r.payload, null, 2)}</pre>
                    <p className="mt-1 break-all text-[#7d776e]">sha256: {r.payloadHash}</p>
                  </details>
                  <ApprovalDecisionForm id={r.id} />
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="History">
            <ul className="divide-y divide-white/5 text-sm">
              {data.history.length === 0 && <li className="py-2 text-[#A7A198]">Abhi koi faisla nahi.</li>}
              {data.history.map((r) => (
                <li key={r.id} className="py-3">
                  <p className="flex flex-wrap justify-between gap-2"><span>{actionLabel(r.action)}</span><span className="text-[10px] uppercase tracking-[0.14em] text-[#B99A68]">{r.status}</span></p>
                  <p className="text-xs text-[#7d776e]">{istTime(r.decisions[0]?.decidedAt ?? r.updatedAt)}{r.decisions[0]?.totpVerified ? " · 2FA verified" : ""}{r.decisions[0]?.note ? ` · ${r.decisions[0].note}` : ""}</p>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      )}
    </main>
  );
}
