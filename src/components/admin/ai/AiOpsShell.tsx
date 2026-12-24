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
    <nav aria-label="AI Command Center" className="mb-6 flex flex-wrap gap-2 border-b border-[#B99A68]/20 pb-3">
      {TABS.map((tab) => (
        <Link key={tab.key} href={tab.href} aria-current={tab.key === active ? "page" : undefined}
          className={`px-3 py-2 text-xs uppercase tracking-[0.14em] ${tab.key === active ? "border border-[#B99A68]/60 text-[#F5E6C8]" : "border border-transparent text-[#A7A198] hover:text-[#E8D8BD]"}`}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function Panel({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="border border-[#B99A68]/20 bg-[#111110] p-5">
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
    <div className="border border-white/10 bg-[#0d0d0d] p-4">
      <p className="text-[10px] uppercase tracking-[0.18em] text-[#A7A198]">{label}</p>
      <p className="mt-2 font-display text-2xl text-[#F5F0E7]">{value}</p>
      {hint && <p className="mt-1 text-xs text-[#7d776e]">{hint}</p>}
    </div>
  );
}

export function NotReady() {
  return (
    <section role="alert" className="border border-amber-600/40 bg-[#1a1408] px-5 py-4 text-sm leading-6 text-amber-100">
      AI Ops ke database tables abhi nahi bane. Project folder mein ye chalao, phir page refresh karo:
      <pre className="mt-3 overflow-x-auto bg-black/40 p-3 text-xs text-amber-50">npx prisma migrate deploy{"\n"}npx prisma generate</pre>
      Uske baad dev server ek baar restart karna.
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
