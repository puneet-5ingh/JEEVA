import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import ProductManager from "@/components/admin/ProductManager";
import ProductManagerHeaderActions from "@/components/admin/ProductManagerHeaderActions";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

export const metadata = { title: "Products" };

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fproducts");

  return (
    <main className="mx-auto min-h-screen max-w-[1600px] bg-[#090909] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <AdminPageHeader
          eyebrow="Catalogue control"
          title="Product Manager"
          description="Create, edit and organise JEEVA products, variants, images, supplier mapping, inventory and merchandising. New Arrival animation is controlled per product."
          actions={<ProductManagerHeaderActions />}
        />
        <ProductManager />
      </div>
    </main>
  );
}
