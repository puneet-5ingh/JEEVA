import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import PromotionReviewClient from "@/components/admin/PromotionReviewClient";

export const dynamic = "force-dynamic";

// Owner-only. Seller promotions are reviewed here before they go live.
export default async function AdminPromotionsPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fpromotions");

  const rows = await db.promotion.findMany({
    where: { status: { in: ["PENDING_APPROVAL", "ACTIVE", "PAUSED", "REJECTED", "ENDED"] } },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true, title: true, code: true, type: true, value: true, minOrderAmount: true, status: true, startsAt: true, endsAt: true, rejectionReason: true,
      seller: { select: { businessName: true, name: true } },
      products: { take: 5, select: { product: { select: { title: true } } } },
    },
  });
  const toRow = (p: (typeof rows)[number]) => ({
    id: p.id,
    title: p.title,
    code: p.code,
    type: p.type,
    value: Number(p.value),
    minOrderAmount: p.minOrderAmount === null ? null : Number(p.minOrderAmount),
    status: p.status,
    seller: p.seller.businessName || p.seller.name,
    products: p.products.map((x) => x.product.title),
    startsAt: p.startsAt ? p.startsAt.toISOString() : null,
    endsAt: p.endsAt ? p.endsAt.toISOString() : null,
    rejectionReason: p.rejectionReason,
  });
  const all = rows.map(toRow);

  return (
    <main className="mx-auto max-w-6xl px-5 py-10 text-[#F5F0E7] sm:px-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-[11px] uppercase tracking-[0.16em] text-[#8F887E]">
        <Link href="/admin" className="hover:text-[#E7C990]">Dashboard</Link>
        <span aria-hidden="true" className="mx-2">/</span>
        <span className="text-[#C9C1B5]">Seller promotions</span>
      </nav>
      <AdminPageHeader eyebrow="Sellers" title="Seller promotions" description="Approve or reject offers that sellers submit. Approved promotions go live." />
      <div className="mt-8">
        <PromotionReviewClient pending={all.filter((r) => r.status === "PENDING_APPROVAL")} recent={all.filter((r) => r.status !== "PENDING_APPROVAL")} />
      </div>
    </main>
  );
}
