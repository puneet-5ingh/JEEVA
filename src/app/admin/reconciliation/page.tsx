import Link from "next/link";
import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { loadReconciliationInput } from "@/lib/reconciliation/load";
import { FINDING_LABELS, reconcileOrder, reconcileRemittance, type Finding, type Severity } from "@/lib/reconciliation/rules";

export const metadata = { title: "Reconciliation" };

export const dynamic = "force-dynamic";

const ORDER_OF: Record<Severity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
const TONE: Record<Severity, string> = { HIGH: "text-red-800", MEDIUM: "text-[#0A0A0A]", LOW: "text-[#5C5C5C]" };

export default async function ReconciliationPage() {
  if (!await getOwnerSession()) redirect("/admin/login?next=%2Fadmin%2Freconciliation");
  const now = new Date();
  const { orders, remittances } = await loadReconciliationInput(now);

  const findings: Finding[] = [
    ...orders.flatMap((o) => reconcileOrder(o, now).map((f) => ({ ...f, reference: f.reference }))),
    ...remittances.flatMap((r) => reconcileRemittance(r)),
  ].sort((a, b) => ORDER_OF[a.severity] - ORDER_OF[b.severity] || a.code.localeCompare(b.code));

  const bySeverity = (s: Severity) => findings.filter((f) => f.severity === s).length;

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="Operations / Finance"
        title="Reconciliation"
        description={`Read-only check of payments, refunds, shipments and the supplier ledger. Covers ${orders.length} orders from the last 90 days and ${remittances.length} COD remittances from the last 180 days. Nothing here changes money or status: fix each item from its order page.`}
      />

      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${bySeverity("HIGH") ? "border-red-500/30 bg-red-50/20 text-red-800" : bySeverity("MEDIUM") ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}>
        <span>{bySeverity("HIGH") ? `${bySeverity("HIGH")} high-severity mismatches need review` : bySeverity("MEDIUM") ? `${bySeverity("MEDIUM")} medium-severity findings to check` : "Payments, shipments and ledger agree for the checked period"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · reconciliation</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Reconciliation brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
          {orders.length} orders checked (90 days) · {remittances.length} COD remittances checked (180 days) · {findings.length} findings in total · {bySeverity("LOW")} low.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        {(["HIGH", "MEDIUM", "LOW"] as Severity[]).map((s) => (
          <div key={s} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-4">
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">{s} severity</p>
            <p className={`mt-2 text-3xl font-semibold ${bySeverity(s) > 0 ? TONE[s] : "text-[#5C5C5C]"}`}>{bySeverity(s)}</p>
          </div>
        ))}
      </section>

      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF]">
        <div className="border-b border-[#0A0A0A]/15 px-5 py-4">
          <h2 className="text-sm font-medium text-[#0A0A0A]">Findings</h2>
        </div>
        {findings.length === 0 ? (
          <p className="px-5 py-8 text-sm text-[#5C5C5C]">No mismatches found. Payments, shipments and the supplier ledger agree for the checked period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-[#F5F5F5] text-[10px] uppercase tracking-wider text-[#0A0A0A]">
                <tr>
                  <th className="px-4 py-3">Sr. No.</th>
                  <th className="px-4 py-3">Severity</th>
                  <th className="px-4 py-3">Check</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Detail</th>
                </tr>
              </thead>
              <tbody>
                {findings.map((f, i) => (
                  <tr key={`${f.code}-${f.reference}-${i}`} className="border-t border-[#0A0A0A]/10 align-top">
                    <td className="px-4 py-3 tabular-nums text-[#5C5C5C]">{i + 1}</td>
                    <td className={`px-4 py-3 font-medium ${TONE[f.severity]}`}>{f.severity}</td>
                    <td className="px-4 py-3">{FINDING_LABELS[f.code] ?? f.code}</td>
                    <td className="px-4 py-3">
                      {f.orderId ? (
                        <Link href={`/admin/orders/${f.orderId}`} className="text-[#0A0A0A] underline-offset-4 hover:underline">{f.reference}</Link>
                      ) : (
                        <span className="text-[#333333]">{f.reference}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#333333]">{f.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
