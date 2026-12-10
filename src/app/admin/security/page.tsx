import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { getOwnerSession, OWNER_COOKIE, hashSessionToken } from "@/lib/owner-auth";
import SecuritySessionManager from "@/components/admin/SecuritySessionManager";

export const dynamic = "force-dynamic";

export default async function AdminSecurityPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fsecurity");
  const now = new Date();
  const cookieStore = await cookies();
  const token = cookieStore.get(OWNER_COOKIE)?.value;
  const current = token ? await db.session.findUnique({ where: { sessionToken: hashSessionToken(token) }, select: { id: true } }) : null;

  const [sessions, lockedAccounts, authEvents, inactiveAdmins] = await Promise.all([
    db.session.findMany({
      where: { expires: { gt: now }, user: { role: { in: ["ADMIN", "SUPER_ADMIN"] } } },
      include: { user: { select: { id: true, email: true, name: true, role: true, isActive: true } } },
      orderBy: { expires: "desc" },
      take: 100,
    }),
    db.user.count({ where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, lockedUntil: { gt: now } } }),
    db.auditLog.findMany({
      where: { action: { in: ["OWNER_LOGIN", "ADMIN_LOGIN", "OWNER_LOGIN_FAILED", "ADMIN_LOGIN_FAILED", "OWNER_LOGOUT"] } },
      include: { actor: { select: { email: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    db.user.count({ where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, isActive: false } }),
  ]);

  const twoFactorConfigured = false;
  return <main className="mx-auto max-w-7xl space-y-7 p-5 text-[#F5F0E7] sm:p-8">
    <header><p className="text-xs uppercase tracking-[.2em] text-[#B99A68]">JEEVA · Access governance</p><h1 className="mt-2 font-display text-4xl">Security centre</h1><p className="mt-2 max-w-3xl text-sm text-[#A7A198]">Admin access visibility, session control, account lock monitoring and authentication audit history.</p></header>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <article className="border border-white/10 bg-[#111] p-5"><p className="text-[10px] uppercase tracking-wider text-[#888]">Active admin sessions</p><p className="mt-2 text-3xl text-[#E7C990]">{sessions.length}</p><p className="mt-1 text-[10px] text-[#777]">Latest 100 unexpired sessions</p></article>
      <article className="border border-white/10 bg-[#111] p-5"><p className="text-[10px] uppercase tracking-wider text-[#888]">Locked admin accounts</p><p className="mt-2 text-3xl text-amber-200">{lockedAccounts}</p><p className="mt-1 text-[10px] text-[#777]">Currently inside lock window</p></article>
      <article className="border border-white/10 bg-[#111] p-5"><p className="text-[10px] uppercase tracking-wider text-[#888]">Disabled admin accounts</p><p className="mt-2 text-3xl">{inactiveAdmins}</p><p className="mt-1 text-[10px] text-[#777]">Cannot sign in while disabled</p></article>
      <article className="border border-red-500/20 bg-[#111] p-5"><p className="text-[10px] uppercase tracking-wider text-[#888]">Admin 2FA</p><p className="mt-2 text-xl text-red-200">{twoFactorConfigured ? "Enabled" : "Not implemented"}</p><p className="mt-1 text-[10px] text-[#777]">Password + lockout is not two-factor authentication</p></article>
    </section>
    <div className="border border-amber-500/20 bg-amber-500/[.04] p-4 text-xs leading-5 text-amber-100/80">Security limitation: the current session schema does not store device fingerprints, IP history or session creation timestamps. This page does not fabricate those details. Admin 2FA enrollment and challenge verification remain a launch blocker.</div>
    <SecuritySessionManager initialSessions={sessions.map((s) => ({ id: s.id, expires: s.expires.toISOString(), user: s.user }))} currentSessionId={current?.id ?? null} />
    <section className="space-y-3"><div><h2 className="font-display text-2xl">Authentication audit trail</h2><p className="mt-1 text-xs text-[#888]">Only events actually written to the audit log are shown; failed attempts are not inferred from missing records.</p></div><div className="overflow-x-auto border border-white/10"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-[#171512] text-[10px] uppercase text-[#B99A68]"><tr><th className="px-4 py-3">Event</th><th className="px-4 py-3">Admin</th><th className="px-4 py-3">IP recorded</th><th className="px-4 py-3">Time</th></tr></thead><tbody>{authEvents.map((event) => <tr key={event.id} className="border-t border-white/10"><td className="px-4 py-3 text-xs">{event.action}</td><td className="px-4 py-3 text-xs">{event.actor?.email || "Unknown actor"}</td><td className="px-4 py-3 text-xs">{event.ip || "Not recorded"}</td><td className="px-4 py-3 text-xs">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(event.createdAt)}</td></tr>)}{authEvents.length === 0 && <tr><td colSpan={4} className="p-8 text-center text-xs text-[#888]">No authentication audit events found.</td></tr>}</tbody></table></div></section>
    <p className="border-t border-[#B99A68]/15 pt-4 text-[10px] leading-5 text-[#716B62]">This is an access-monitoring and session-revocation tool, not a complete security certification. Rate limiting, 2FA, backup recovery, external monitoring and penetration testing still require dedicated implementation and verification.</p>
  </main>;
}
