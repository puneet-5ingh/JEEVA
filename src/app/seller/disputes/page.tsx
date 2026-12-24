import type { Metadata } from "next";
import { db } from "@/lib/db";
import { NotLinked, PageHeader, panel, resolveSellerPage } from "@/lib/seller-page";
import { DISPUTE_STATUS_LABELS, disputeReasonLabel, isOpenDispute } from "@/lib/disputes";
import SellerDisputesClient from "@/components/seller/SellerDisputesClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Disputes", robots: { index: false, follow: false } };

// Disputes on this seller's own items. Buyer contact details are never shown.
export default async function SellerDisputesPage() {
  const seller = await resolveSellerPage("/seller/disputes");
  if (!seller) return <NotLinked />;
  const disputes = await db.dispute.findMany({
    where: { sellerId: seller.id },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true, reason: true, status: true, respondBy: true, resolution: true, createdAt: true, orderItemId: true,
      order: { select: { orderNumber: true, items: { where: { sellerId: seller.id }, select: { id: true, titleSnapshot: true, quantity: true } } } },
      messages: { orderBy: { createdAt: "asc" }, select: { id: true, authorRole: true, body: true, createdAt: true } },
    },
  });
  const now = Date.now();
  const rows = disputes.map((d) => {
    const item = d.orderItemId ? d.order.items.find((i) => i.id === d.orderItemId) : null;
    return {
      id: d.id,
      reasonLabel: disputeReasonLabel(d.reason),
      statusLabel: DISPUTE_STATUS_LABELS[d.status],
      open: isOpenDispute(d.status),
      overdue: d.status === "OPEN" && d.respondBy.getTime() < now,
      orderNumber: d.order.orderNumber,
      itemLabel: item ? `${item.titleSnapshot} × ${item.quantity}` : `${d.order.items.length} item${d.order.items.length === 1 ? "" : "s"} from your store`,
      respondBy: d.respondBy.toISOString(),
      resolution: d.resolution,
      createdAt: d.createdAt.toISOString(),
      messages: d.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
    };
  });
  const waiting = rows.filter((r) => r.open).length;

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Disputes" description={`Problems buyers reported with your orders. Reply within 48 hours so JEEVA can decide fairly. ${waiting} open.`} />
        <section className={panel}><SellerDisputesClient disputes={rows} /></section>
      </div>
    </main>
  );
}
