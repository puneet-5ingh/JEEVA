import Link from "next/link";
import type { ReactNode } from "react";

const TABS = [
  { href: "/admin/ai", label: "Overview", key: "overview" },
  { href: "/admin/ai/tasks", label: "Task Board", key: "tasks" },
  { href: "/admin/ai/approvals", label: "Approval Center", key: "approvals" },
  { href: "/admin/ai/agents", label: "Agents", key: "agents" },
] as const;

export type AiTab = (typeof TABS)[number]["key"];

export function AiOpsNav({ active }: { active: AiTab }) {
  return (
    <nav aria-label="AI Command Center" className="mb-6 flex flex-wrap gap-2 border-b border-[#0A0A0A]/20 pb-3">
      {TABS.map((tab) => (
        <Link key={tab.key} href={tab.href} aria-current={tab.key === active ? "page" : undefined}
          className={`px-3 py-2 text-xs uppercase tracking-[0.14em] ${tab.key === active ? "border border-[#0A0A0A]/60 text-[#0A0A0A]" : "border border-transparent text-[#5C5C5C] hover:text-[#0A0A0A]"}`}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function Panel({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="border border-black/10 bg-[#EFEFEF] p-4">
      <p className="text-[10px] uppercase tracking-[0.18em] text-[#5C5C5C]">{label}</p>
      <p className="mt-2 font-display text-2xl text-[#0A0A0A]">{value}</p>
      {hint && <p className="mt-1 text-xs text-[#8A8A8A]">{hint}</p>}
    </div>
  );
}

export function NotReady() {
  return (
    <section role="alert" className="border border-warn/40 bg-[#FFFFFF] px-5 py-4 text-sm leading-6 text-warn">
      The AI Ops database tables are not set up yet. Run these in the project folder, then refresh this page:
      <pre className="mt-3 overflow-x-auto bg-[#F5F5F5] p-3 text-xs text-warn">npx prisma migrate deploy{"\n"}npx prisma generate</pre>
      Then restart the dev server once.
    </section>
  );
}

export function istTime(date: Date | null | undefined): string {
  if (!date) return "—";
  return date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/**
 * True when AI Ops is not set up yet: the migration has not run (P2021/P2022), or
 * the Prisma client was generated before the Ai* models existed (delegate missing).
 */
export function isMissingTableError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "P2021" || code === "P2022") return true;
  return error instanceof TypeError && /Cannot read properties of undefined \(reading '(groupBy|findMany|findFirst|findUnique|count|updateMany)'\)/.test(error.message);
}
