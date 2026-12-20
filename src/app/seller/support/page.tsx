import type { Metadata } from "next";
import { db } from "@/lib/db";
import SellerSupportClient from "@/components/seller/SellerSupportClient";
import { NotLinked, PageHeader, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Support · JEEVA Seller", robots: { index: false, follow: false } };

// Only tickets linked to this seller are shown. Customer email and contact details are never selected.
export default async function SupportPage() {
  const seller = await resolveSellerPage("/seller/support");
  if (!seller) return <NotLinked />;

  const tickets = await db.supportTicket.findMany({
    where: { sellerId: seller.id },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: { id: true, subject: true, orderRef: true, status: true, messages: { orderBy: { createdAt: "asc" }, take: 100, select: { id: true, body: true, fromStaff: true, createdAt: true } } },
  });

  return (
    <main className="mx-auto max-w-[1100px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Support & disputes" description="Customer tickets about your orders and products. Reply here; JEEVA support can also step in." />
        <SellerSupportClient tickets={tickets.map((t) => ({ ...t, messages: t.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })) }))} />
      </div>
    </main>
  );
}
