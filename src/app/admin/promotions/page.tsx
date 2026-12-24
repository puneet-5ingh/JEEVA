import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import PromotionReviewClient from "@/components/admin/PromotionReviewClient";

export const metadata = { title: "Seller promotions" };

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
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-[11px] uppercase tracking-[0.16em] text-[#5C5C5C]">
        <Link href="/admin" className="hover:text-[#0A0A0A]">Dashboard</Link>
        <span aria-hidden="true" className="mx-2">/</span>
        <span className="text-[#333333]">Seller promotions</span>
      </nav>
      <AdminPageHeader eyebrow="Sellers" title="Seller promotions" description="Approve or reject offers that sellers submit. Approved offers apply at checkout: automatically, or when the buyer enters the offer's coupon code. The seller funds them: the discount and any waived delivery are deducted from the seller's payable." />
      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${all.filter((r) => r.status === "PENDING_APPROVAL").length ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}>
        <span>{all.filter((r) => r.status === "PENDING_APPROVAL").length ? `${all.filter((r) => r.status === "PENDING_APPROVAL").length} seller promotions waiting for your approval` : "No seller promotion is waiting for approval"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Live · seller offers</span>
      </section>

      <section className="border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Promotions brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
          {all.length} seller promotions loaded · {all.filter((r) => r.status === "PENDING_APPROVAL").length} waiting · {all.filter((r) => r.status === "ACTIVE").length} active · {all.filter((r) => r.status === "PAUSED").length} paused · {all.filter((r) => r.status === "REJECTED").length} rejected.
        </p>
      </section>

      <div className="mt-8">
        <PromotionReviewClient pending={all.filter((r) => r.status === "PENDING_APPROVAL")} recent={all.filter((r) => r.status !== "PENDING_APPROVAL")} />
      </div>
    </main>
  );
}
