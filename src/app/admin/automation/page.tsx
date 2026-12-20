import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { loadRules, previewRule, AUTOMATION_META } from "@/lib/order-automation";
import { isShiprocketConfigured } from "@/lib/shiprocket";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import OrderAutomationClient from "@/components/admin/OrderAutomationClient";

export const dynamic = "force-dynamic";

export default async function AdminAutomationPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fautomation");

  const rules = await loadRules();
  const previews = await Promise.all(rules.map((rule) => previewRule(rule)));
  const runs = await db.auditLog.findMany({
    where: { action: "ORDER_AUTOMATION_RUN" },
    orderBy: { createdAt: "desc" },
    take: 12,
    select: { id: true, createdAt: true, entityId: true, after: true },
  });

  const rows = rules.map((rule, index) => ({
    ...AUTOMATION_META[rule.key],
    ...rule,
    preview: previews[index] ?? { count: 0, capped: false },
  }));

  return (
    <main className="mx-auto max-w-6xl px-5 py-10 text-[#F5F0E7] sm:px-8">
      <AdminPageHeader
        eyebrow="Sales · Operations"
        title="Order automation"
        description="Let JEEVA handle routine order steps on a schedule. Every rule is off until you turn it on, and each run is capped and logged."
      />
      <OrderAutomationClient
        rules={rows}
        shiprocketReady={isShiprocketConfigured()}
        runs={runs.map((run) => ({ id: run.id, createdAt: run.createdAt.toISOString(), key: run.entityId, after: run.after as Record<string, unknown> | null }))}
      />
    </main>
  );
}
