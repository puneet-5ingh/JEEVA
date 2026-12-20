import type { Metadata } from "next";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { NotLinked, PageHeader, dayLabel, panel, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Security · JEEVA Seller", robots: { index: false, follow: false } };

// Shows only the signed-in seller's own active sessions. Session tokens are never selected or shown.
export default async function SecurityPage() {
  const seller = await resolveSellerPage("/seller/security");
  if (!seller) return <NotLinked />;
  const customer = await getCustomerSession();
  const sessions = customer
    ? await db.session.findMany({ where: { userId: customer.id, expires: { gt: new Date() } }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, ip: true, userAgent: true, createdAt: true, expires: true } })
    : [];

  return (
    <main className="mx-auto max-w-[1100px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Security" description="Devices currently signed in to your seller account. If you do not recognise one, change your password right away." />
        <section className={panel} aria-label="Active sessions">
          {sessions.length ? (
            <ul className="divide-y divide-white/10">
              {sessions.map((s) => (
                <li key={s.id} className="grid gap-1 py-4 first:pt-0 last:pb-0 md:grid-cols-[1fr_auto]">
                  <div className="min-w-0">
                    <p className="truncate text-sm text-[#F5F0E7]">{s.userAgent ?? "Unknown device"}</p>
                    <p className="text-xs text-[#A7A198]">IP {s.ip ?? "not recorded"}</p>
                  </div>
                  <p className="text-xs text-[#777168]">Signed in {dayLabel(s.createdAt)} · expires {dayLabel(s.expires)}</p>
                </li>
              ))}
            </ul>
          ) : <p className="py-6 text-center text-sm text-[#777168]">No active sessions found.</p>}
        </section>
        <p className="text-xs text-[#777168]">Signing out other devices from this page is not available yet. Ask JEEVA support if you need an account-wide sign-out.</p>
      </div>
    </main>
  );
}
