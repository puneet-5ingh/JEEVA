import type { Metadata } from "next";
import { db } from "@/lib/db";
import SellerPromotionsClient from "@/components/seller/SellerPromotionsClient";
import { NotLinked, PageHeader, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Promotions · JEEVA Seller", robots: { index: false, follow: false } };

// Promotions need owner approval before they go live. Only this seller's products are offered.
export default async function PromotionsPage() {
  const seller = await resolveSellerPage("/seller/promotions");
  if (!seller) return <NotLinked />;

  const [products, promotions] = await Promise.all([
    db.product.findMany({ where: { sellerId: seller.id }, orderBy: { title: "asc" }, take: 300, select: { id: true, title: true } }),
    db.promotion.findMany({ where: { sellerId: seller.id }, orderBy: { createdAt: "desc" }, take: 100, select: { id: true, title: true, code: true, type: true, value: true, status: true, rejectionReason: true, endsAt: true } }),
  ]);

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Promotions" description="Create offers on your products. JEEVA reviews each promotion before it goes live." />
        <SellerPromotionsClient
          products={products}
          promotions={promotions.map((p) => ({ ...p, value: Number(p.value), endsAt: p.endsAt ? p.endsAt.toISOString() : null }))}
        />
      </div>
    </main>
  );
}
