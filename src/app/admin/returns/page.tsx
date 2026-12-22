import { db } from "@/lib/db";
import { requirePagePermission } from "@/lib/admin-page-guard";
import ReturnsOperationsClient from "@/components/admin/ReturnsOperationsClient";

export const metadata = { title: "Returns & refunds" };
export const dynamic = "force-dynamic";
export default async function AdminReturnsPage() {
  const actor = await requirePagePermission("returns:manage", "/admin/returns");
  const rows = await db.returnRequest.findMany({
    include: { orderItem: { include: { order: { select: { id: true, orderNumber: true, email: true, isDemo: true } }, product: { select: { title: true } }, variant: { select: { sku: true } } } }, user: { select: { name: true, email: true } }, refunds: { select: { id: true, amount: true, status: true } } },
    orderBy: { createdAt: "desc" }, take: 300,
  });
  const initial = rows.map(r => ({ id:r.id, orderId:r.orderItem.order.id, orderNumber:r.orderItem.order.orderNumber, email:r.user?.email || r.orderItem.order.email, customerName:r.user?.name || "", product:r.orderItem.product.title, sku:r.orderItem.variant.sku, quantity:r.quantity, reason:r.reason, details:r.details, status:r.status, decisionNote:r.decisionNote, isDemo:r.orderItem.order.isDemo, createdAt:r.createdAt.toISOString(), refunds:(actor.isOwner?r.refunds:[]).map(x=>({id:x.id,amount:Number(x.amount),status:x.status})) }));
  return <ReturnsOperationsClient initial={initial} />;
}