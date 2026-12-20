import type { Metadata } from "next";
import { db } from "@/lib/db";
import SellerQuestionsClient from "@/components/seller/SellerQuestionsClient";
import { NotLinked, PageHeader, dayLabel, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Customer questions · JEEVA Seller", robots: { index: false, follow: false } };

// Only questions on this seller's own products are loaded. Hidden questions are shown so they can be restored later.
export default async function QuestionsPage() {
  const seller = await resolveSellerPage("/seller/questions");
  if (!seller) return <NotLinked />;

  const rows = await db.customerQuestion.findMany({
    where: { product: { sellerId: seller.id }, status: { in: ["OPEN", "ANSWERED", "HIDDEN"] } },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: { id: true, question: true, answer: true, status: true, createdAt: true, product: { select: { title: true } } },
  });

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Customer questions" description="Questions customers asked about your products. Answer them here." />
        <SellerQuestionsClient questions={rows.map((r) => ({ id: r.id, product: r.product.title, question: r.question, answer: r.answer, status: r.status, askedOn: dayLabel(r.createdAt) }))} />
      </div>
    </main>
  );
}
