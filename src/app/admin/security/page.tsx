import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { getOwnerSession, OWNER_COOKIE, hashSessionToken } from "@/lib/owner-auth";
import SecuritySessionManager from "@/components/admin/SecuritySessionManager";
import RecoveryCodesPanel from "@/components/admin/RecoveryCodesPanel";

export const dynamic = "force-dynamic";

export default async function AdminSecurityPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fsecurity");
  const now = new Date();
  const cookieStore = await cookies();
  const token = cookieStore.get(OWNER_COOKIE)?.value;
  const current = token ? await db.session.findUnique({ where: { sessionToken: hashSessionToken(token) }, select: { id: true } }) : null;

  const [sessions, lockedAccounts, authEvents, inactiveAdmins, ownerTwoFactor] = await Promise.all([
    db.session.findMany({
      where: { expires: { gt: now }, user: { role: { in: ["ADMIN", "SUPER_ADMIN"] } } },
      include: { user: { select: { id: true, email: true, name: true, role: true, isActive: true } } },
      orderBy: { expires: "desc" },
      take: 100,
    }),
    db.user.count({ where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, lockedUntil: { gt: now } } }),
    db.auditLog.findMany({
      where: { action: { in: ["OWNER_LOGIN", "STAFF_LOGIN", "OWNER_PASSWORD_OK_2FA_PENDING", "OWNER_2FA_FAILED", "OWNER_2FA_ENABLED", "OWNER_2FA_RESET_BY_SERVER", "OWNER_RECOVERY_CODES_REGENERATED", "ADMIN_PASSWORD_CHANGED", "OWNER_LOGOUT", "STAFF_LOGOUT"] } },
      include: { actor: { select: { email: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    db.user.count({ where: { role: { in: ["ADMIN", "SUPER_ADMIN"] }, isActive: false } }),
    db.user.findUnique({ where: { id: owner.id }, select: { totpEnabledAt: true, recoveryCodeHashes: true } }),
  ]);

  const twoFactorConfigured = Boolean(ownerTwoFactor?.totpEnabledAt);
  const recoveryLeft = ownerTwoFactor?.recoveryCodeHashes.length ?? 0;
  return <main className="mx-auto max-w-7xl space-y-7 p-5 text-[#F5F0E7] sm:p-8">
    <header><p className="text-xs uppercase tracking-[.2em] text-[#B99A68]">JEEVA · Access governance</p><h1 className="mt-2 font-display text-4xl">Security centre</h1><p className="mt-2 max-w-3xl text-sm text-[#A7A198]">Admin access visibility, session control, account lock monitoring and authentication audit history.</p></header>
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <article className="border border-white/10 bg-[#111] p-5"><p className="text-[10px] uppercase tracking-wider text-[#888]">Active admin sessions</p><p className="mt-2 text-3xl text-[#E7C990]">{sessions.length}</p><p className="mt-1 text-[10px] text-[#777]">Latest 100 unexpired sessions</p></article>
      <article className="border border-white/10 bg-[#111] p-5"><p className="text-[10px] uppercase tracking-wider text-[#888]">Locked admin accounts</p><p className="mt-2 text-3xl text-amber-200">{lockedAccounts}</p><p className="mt-1 text-[10px] text-[#777]">Currently inside lock window</p></article>
      <article className="border border-white/10 bg-[#111] p-5"><p className="text-[10px] uppercase tracking-wider text-[#888]">Disabled admin accounts</p><p className="mt-2 text-3xl">{inactiveAdmins}</p><p className="mt-1 text-[10px] text-[#777]">Cannot sign in while disabled</p></article>
      <article className="border border-red-500/20 bg-[#111] p-5"><p className="text-[10px] uppercase tracking-wider text-[#888]">Admin 2FA</p><p className={`mt-2 text-xl ${twoFactorConfigured ? "text-emerald-300" : "text-red-200"}`}>{twoFactorConfigured ? "Enabled (authenticator app)" : "Not enabled"}</p><p className="mt-1 text-[10px] text-[#777]">{twoFactorConfigured ? `Required on every owner sign-in · ${recoveryLeft} recovery codes left` : "Required at next sign-in"}</p></article>
    </section>
    {recoveryLeft <= 3 && twoFactorConfigured && <div className="border border-amber-500/30 bg-amber-500/[.06] p-4 text-xs text-amber-100">Only {recoveryLeft} recovery codes left. Regenerate them below.</div>}
    <RecoveryCodesPanel />
    <div className="border border-white/10 bg-[#111] p-4 text-xs leading-5 text-[#A7A198]">Sessions created after the 2FA upgrade record IP, browser and sign-in time. Lost both your phone and recovery codes? Someone with server access runs <code className="text-[#E8D8BD]">npm run admin:reset-2fa -- your@email --confirm</code>; you then set up the authenticator again.</div>
    <SecuritySessionManager initialSessions={sessions.map((s) => ({ id: s.id, expires: s.expires.toISOString(), user: s.user }))} currentSessionId={current?.id ?? null} />
    <section className="space-y-3"><div><h2 className="font-display text-2xl">Authentication audit trail</h2><p className="mt-1 text-xs text-[#888]">Only events actually written to the audit log are shown; failed attempts are not inferred from missing records.</p></div><div className="overflow-x-auto border border-white/10"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-[#171512] text-[10px] uppercase text-[#B99A68]"><tr><th className="px-4 py-3">Event</th><th className="px-4 py-3">Admin</th><th className="px-4 py-3">IP recorded</th><th className="px-4 py-3">Time</th></tr></thead><tbody>{authEvents.map((event) => <tr key={event.id} className="border-t border-white/10"><td className="px-4 py-3 text-xs">{event.action}</td><td className="px-4 py-3 text-xs">{event.actor?.email || "Unknown actor"}</td><td className="px-4 py-3 text-xs">{event.ip || "Not recorded"}</td><td className="px-4 py-3 text-xs">{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(event.createdAt)}</td></tr>)}{authEvents.length === 0 && <tr><td colSpan={4} className="p-8 text-center text-xs text-[#888]">No authentication audit events found.</td></tr>}</tbody></table></div></section>
    <p className="border-t border-[#B99A68]/15 pt-4 text-[10px] leading-5 text-[#716B62]">Owner sign-in requires password + authenticator code. This page is an access-monitoring and session-revocation tool, not a security certification; external monitoring and penetration testing are still recommended before launch.</p>
  </main>;
}
