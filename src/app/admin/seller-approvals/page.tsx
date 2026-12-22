import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import SellerApprovalList from "@/components/admin/SellerApprovalList";
import { checkListing } from "@/lib/listing-checks";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seller approvals", robots: { index: false, follow: false } };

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
      description: true,
      specs: true,
      weightGrams: true,
      variants: { select: { stock: true, size: true, colorName: true } },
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
    issues: checkListing({
      title: product.title,
      description: product.description,
      imageCount: product._count.media,
      specCount: Object.keys((product.specs ?? {}) as Record<string, unknown>).length,
      price: Number(product.price),
      variants: product.variants,
      weightGrams: product.weightGrams,
    }),
  }));

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Supplier catalogue" title="Seller approvals" description="Products submitted by sellers wait here. Approving makes them live on the storefront. Rejecting sends them back to the seller with your reason." />
      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${rows.length ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
        <span>{rows.length ? `${rows.length} seller products are waiting for your approval` : "No seller product is waiting for approval"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · approvals</span>
      </section>

      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111110] to-[#111110] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Approvals brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
          {rows.length} products waiting · {rows.reduce((sum, row) => sum + row.totalStock, 0)} units in total · {rows.filter((row) => row.mediaCount === 0).length} without images · {rows.filter((row) => row.issues.some((issue) => issue.level === "block")).length} blocked by auto-checks · {rows.filter((row) => row.issues.length > 0).length} with warnings.
        </p>
      </section>

      <section className="border border-[#B99A68]/20 bg-[#111110] p-5">
        <SellerApprovalList products={rows} />
      </section>
    </main>
  );
}
