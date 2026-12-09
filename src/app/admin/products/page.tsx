import { redirect } from "next/navigation";
import Link from "next/link";
import { getOwnerSession } from "@/lib/owner-auth";
import ProductManager from "@/components/admin/ProductManager";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fproducts");

  return (
    <main className="min-h-screen bg-[#090909] text-[#F5F0E7]">
      <div className="mx-auto max-w-7xl px-5 py-10">
        <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 text-xs uppercase tracking-[0.25em] text-[#B99A68]">Catalogue control</p>
            <h1 className="font-display text-4xl sm:text-5xl">Product Manager</h1>
            <p className="mt-3 max-w-3xl text-sm leading-6 text-[#A7A198]">
              Create, edit and organise JEEVA products, variants, images, supplier mapping,
              inventory and merchandising. New Arrival animation is controlled per product.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/categories" className="border border-[#B99A68]/40 px-4 py-3 text-xs uppercase tracking-wider text-[#D9BD8D] hover:border-[#D9BD8D]">Manage categories</Link>
            <a href="#product-form" className="bg-[#C7A46B] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#090909] hover:bg-[#D8B77E]">+ Add product</a>
          </div>
        </div>
        <ProductManager />
      </div>
    </main>
  );
}
