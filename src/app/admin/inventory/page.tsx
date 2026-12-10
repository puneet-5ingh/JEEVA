import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import InventoryOperationsClient from "@/components/admin/InventoryOperationsClient";

export const dynamic = "force-dynamic";

export default async function AdminInventoryPage() {
  if (!await getOwnerSession()) redirect("/admin/login?next=%2Fadmin%2Finventory");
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
    supplier: v.product.seller?.businessName || v.product.seller?.name || "Unassigned",
    movements: v.movements.map((m) => ({ id: m.id, delta: m.delta, reason: m.reason, createdAt: m.createdAt.toISOString() })),
  }));
  return <InventoryOperationsClient variants={variants} />;
}
