import { db } from "@/lib/db";
import { requirePagePermission } from "@/lib/admin-page-guard";
import SupportOperationsClient from "@/components/admin/SupportOperationsClient";

export const metadata = { title: "Support" };

export const dynamic = "force-dynamic";

export default async function AdminSupportPage() {
  await requirePagePermission("support:manage", "/admin/support");
  const tickets = await db.supportTicket.findMany({
    include: { messages: { orderBy: { createdAt: "asc" }, take: 100, select: { id: true, body: true, fromStaff: true, createdAt: true } } },
    orderBy: { updatedAt: "desc" }, take: 200,
  });
  const initial = tickets.map(t => ({ ...t, createdAt: t.createdAt.toISOString(), updatedAt: t.updatedAt.toISOString(), messages: t.messages.map(m => ({ ...m, createdAt: m.createdAt.toISOString() })) }));
  return <SupportOperationsClient initial={initial} />;
}
