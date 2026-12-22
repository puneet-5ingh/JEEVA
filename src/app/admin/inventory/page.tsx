import { db } from "@/lib/db";
import { requirePagePermission } from "@/lib/admin-page-guard";
import InventoryOperationsClient from "@/components/admin/InventoryOperationsClient";

export const metadata = { title: "Inventory" };

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  const actor = await requirePagePermission("inventory:update", "/admin/inventory");
  const rows = await db.productVariant.findMany({
    where: { product: { deletedAt: null } },
    include: {
      product: { select: { id: true, title: true, status: true, seller: { select: { name: true, businessName: true } } } },
      movements: { orderBy: { createdAt: "desc" }, take: 5, select: { id: true, delta: true, reason: true, createdAt: true } },
    },
    orderBy: [{ stock: "asc" }, { product: { title: "asc" } }],
    take: 500,
  });
  const variants = rows.map((v) => ({
    id: v.id, productId: v.product.id, title: v.product.title, productStatus: v.product.status,
    sku: v.sku, size: v.size, colorName: v.colorName, stock: v.stock,
    threshold: v.lowStockThreshold, active: v.isActive,
    // Supplier identity is owner-only.
    supplier: actor.isOwner ? v.product.seller?.businessName || v.product.seller?.name || "Unassigned" : "Restricted",
    movements: v.movements.map((m) => ({ id: m.id, delta: m.delta, reason: m.reason, createdAt: m.createdAt.toISOString() })),
  }));
  return <InventoryOperationsClient variants={variants} />;
}
