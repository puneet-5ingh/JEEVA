import Link from "next/link";
import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import ProductManager from "@/components/admin/ProductManager";

export const dynamic = "force-dynamic";

export default async function AdminProductsPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login");

  return (
    <main className="min-h-screen bg-[#090909] text-[#F5F0E7]">
      <header className="border-b border-[#B99A68]/25">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-6">
          <div>
            <Link href="/" className="font-display text-3xl tracking-[0.2em]">JEEVA</Link>
            <p className="mt-1 text-[10px] uppercase tracking-[0.28em] text-[#B99A68]">Product administration</p>
          </div>
          <Link href="/admin" className="text-xs uppercase tracking-wider text-[#D9BD8D] underline">Back to dashboard</Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10">
        <p className="mb-2 text-xs uppercase tracking-[0.25em] text-[#B99A68]">Catalogue control</p>
        <h1 className="mb-3 font-display text-4xl sm:text-5xl">Product Manager</h1>
        <p className="mb-8 max-w-3xl text-sm leading-6 text-[#A7A198]">
          Create and manage products, pricing, images, variants, inventory and merchandising.
          Product animation is enabled only for products marked New Arrival.
        </p>
        <ProductManager />
      </div>
    </main>
  );
}
