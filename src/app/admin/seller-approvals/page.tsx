import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import SellerApprovalList from "@/components/admin/SellerApprovalList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seller approvals · JEEVA Admin", robots: { index: false, follow: false } };

export default async function SellerApprovalsPage() {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Fseller-approvals");

  const pending = await db.product.findMany({
    where: { status: "PENDING_APPROVAL", deletedAt: null },
    select: {
      id: true,
      title: true,
      price: true,
      sellerCostPrice: true,
      createdAt: true,
      seller: { select: { name: true, businessName: true } },
      variants: { select: { stock: true } },
      _count: { select: { media: true, variants: true } },
    },
    orderBy: { createdAt: "asc" },
    take: 200,
  });

  const rows = pending.map((product) => ({
    id: product.id,
    title: product.title,
    price: product.price.toString(),
    sellerCostPrice: product.sellerCostPrice?.toString() ?? null,
    createdAt: product.createdAt.toISOString(),
    seller: product.seller?.businessName || product.seller?.name || "Seller",
    totalStock: product.variants.reduce((sum, variant) => sum + variant.stock, 0),
    variantCount: product._count.variants,
    mediaCount: product._count.media,
  }));

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Supplier catalogue" title="Seller approvals" description="Products submitted by sellers wait here. Approving makes them live on the storefront. Rejecting sends them back to the seller with your reason." />
      <section className="border border-[#B99A68]/20 bg-[#111110] p-5">
        <SellerApprovalList products={rows} />
      </section>
    </main>
  );
}
