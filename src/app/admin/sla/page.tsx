import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { detectSlaBreaches } from "@/lib/sla/detect";
import { SLA_RULES } from "@/lib/sla/policy";

export const metadata = { title: "SLA monitor" };

export const dynamic = "force-dynamic";

const fmt = (date: Date) => date.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function SlaMonitorPage() {
  if (!await getOwnerSession()) redirect("/admin/login?next=%2Fadmin%2Fsla");
  const now = new Date();
  const [{ breaches, checkedOrders, checkedReturns, checkedSellerOrders }, recentAlerts] = await Promise.all([
    detectSlaBreaches(now),
    db.notification.findMany({
      where: { type: "SLA_BREACH", channel: "IN_APP" },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: { id: true, title: true, body: true, createdAt: true },
    }),
  ]);
  const sorted = [...breaches].sort((a, b) => b.hoursOver - a.hoursOver);

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="Operations"
        title="SLA monitor"
        description={`Orders, returns and seller orders that have stayed too long in one status. Checked ${checkedOrders} orders, ${checkedReturns} returns and ${checkedSellerOrders} seller orders at load time.`}
      />

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${sorted.length ? "border-red-500/30 bg-red-950/20 text-red-200" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
        <span>{sorted.length ? `${sorted.length} orders or returns are past their status time limit` : "Every order and return is within its time limit"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · SLA</span>
      </section>

      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111110] to-[#111110] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">SLA brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
          Checked {checkedOrders} orders, {checkedReturns} returns and {checkedSellerOrders} seller orders · {sorted.length} current breaches · {recentAlerts.length} recent breach alerts.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {SLA_RULES.map((rule) => {
          const count = breaches.filter((b) => b.rule.id === rule.id).length;
          return (
            <div key={rule.id} className="border border-[#B99A68]/20 bg-[#111110] p-4">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">{rule.label}</p>
              <p className={`mt-2 text-3xl font-semibold ${count > 0 ? "text-red-300" : "text-[#E7C990]"}`}>{count}</p>
              <p className="mt-1 text-xs text-[#8F887E]">Limit {rule.limitHours} hours</p>
            </div>
          );
        })}
      </section>

      <section className="border border-[#B99A68]/20 bg-[#111110]">
        <div className="border-b border-[#B99A68]/15 px-5 py-4">
          <h2 className="text-sm font-medium text-[#E7C990]">Current breaches</h2>
        </div>
        {sorted.length === 0 ? (
          <p className="px-5 py-8 text-sm text-[#8F887E]">No breaches right now. Every order and return is within its limit.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-[#171512] text-[10px] uppercase tracking-wider text-[#B99A68]">
                <tr>
                  <th className="px-4 py-3">Sr. No.</th>
                  <th className="px-4 py-3">Rule</th>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">In this status since</th>
                  <th className="px-4 py-3 text-right">Over limit by</th>
                </tr>
              </thead>
              <tbody>
                {sorted.map((b, i) => (
                  <tr key={`${b.rule.id}-${b.entityId}`} className="border-t border-[#B99A68]/10">
                    <td className="px-4 py-3 tabular-nums text-[#A7A198]">{i + 1}</td>
                    <td className="px-4 py-3">{b.rule.label}</td>
                    <td className="px-4 py-3">
                      <Link href={`/admin/orders/${b.orderId}`} className="text-[#E7C990] underline-offset-4 hover:underline">{b.orderNumber}</Link>
                      {b.subject === "RETURN" && <span className="ml-2 text-[10px] uppercase text-[#8F887E]">return</span>}
                      {b.subject === "SELLER" && <span className="ml-2 text-[10px] uppercase text-[#8F887E]">seller · {b.sellerName}</span>}
                    </td>
                    <td className="px-4 py-3 text-[#C9BFAE]">{b.status.replaceAll("_", " ").toLowerCase()}</td>
                    <td className="px-4 py-3 text-[#C9BFAE]">{fmt(b.enteredAt)}</td>
                    <td className="px-4 py-3 text-right font-medium text-red-300">{b.hoursOver} h</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="border border-[#B99A68]/20 bg-[#111110]">
        <div className="border-b border-[#B99A68]/15 px-5 py-4">
          <h2 className="text-sm font-medium text-[#E7C990]">Recent breach alerts</h2>
        </div>
        {recentAlerts.length === 0 ? (
          <p className="px-5 py-6 text-sm text-[#8F887E]">No breach alerts yet. Alerts appear here once the SLA check runs.</p>
        ) : (
          <ul className="divide-y divide-[#B99A68]/10">
            {recentAlerts.map((alert, i) => (
              <li key={alert.id} className="px-5 py-3">
                <p className="text-sm text-[#F5F0E7]"><span className="mr-2 tabular-nums text-xs text-[#777168]">#{i + 1}</span>{alert.title}</p>
                <p className="mt-0.5 text-xs text-[#8F887E]">{alert.body}</p>
                <p className="mt-1 text-[10px] text-[#777]">{fmt(alert.createdAt)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
