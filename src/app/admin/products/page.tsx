import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import ProductManager from "@/components/admin/ProductManager";
import ProductManagerHeaderActions from "@/components/admin/ProductManagerHeaderActions";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

export const metadata = { title: "Products" };

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fproducts");
  const waiting = await db.product.count({ where: { status: "PENDING_APPROVAL", deletedAt: null } });

  return (
    <main className="mx-auto min-h-screen max-w-[1600px] bg-[#090909] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <AdminPageHeader
          eyebrow="Catalogue control"
          title="Product Manager"
          description="Create, edit and organise JEEVA products, variants, images, supplier mapping, inventory and merchandising. New Arrival animation is controlled per product."
          actions={<ProductManagerHeaderActions />}
        />
        {waiting > 0 && (
          <Link href="/admin/seller-approvals" className="flex flex-wrap items-center justify-between gap-3 border border-[#D4AF72]/40 bg-[#D4AF72]/[0.07] px-5 py-4 text-sm text-[#F5F0E7] transition hover:border-[#D4AF72]">
            <span><strong className="text-[#E7C990]">{waiting}</strong> seller product{waiting === 1 ? " is" : "s are"} waiting for your approval.</span>
            <span className="text-[10px] uppercase tracking-[0.2em] text-[#E7C990]">Open listing approvals →</span>
          </Link>
        )}
        <ProductManager />
      </div>
    </main>
  );
}
