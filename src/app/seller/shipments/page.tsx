import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { NotLinked, PageHeader, dayLabel, label, panel, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shipments · JEEVA Seller", robots: { index: false, follow: false } };

const STAGES = ["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "DELIVERED"] as const;

// Tracking for shipments that belong to this seller only. Booking and AWB stay with the store owner.
export default async function ShipmentsPage() {
  const seller = await resolveSellerPage("/seller/shipments");
  if (!seller) return <NotLinked />;

  const [shipments, grouped] = await Promise.all([
    db.shipment.findMany({
      where: { sellerId: seller.id, cancelledAt: null },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, orderId: true, courier: true, trackingNumber: true, trackingUrl: true, status: true, shippedAt: true, estimatedDeliveryAt: true, deliveredAt: true, labelUrl: true },
    }),
    db.shipment.groupBy({ by: ["status"], where: { sellerId: seller.id, cancelledAt: null }, _count: { _all: true } }),
  ]);

  const orderIds = [...new Set(shipments.map((s) => s.orderId))];
  const [orders, subOrders] = await Promise.all([
    db.order.findMany({ where: { id: { in: orderIds } }, select: { id: true, orderNumber: true } }),
    db.sellerSubOrder.findMany({ where: { sellerId: seller.id, orderId: { in: orderIds } }, select: { id: true, orderId: true } }),
  ]);
  const orderNo = new Map(orders.map((o) => [o.id, o.orderNumber]));
  const subId = new Map(subOrders.map((s) => [s.orderId, s.id]));
  const countFor = (status: string) => grouped.find((g) => g.status === status)?._count._all ?? 0;
  const delayed = shipments.filter((s) => !s.deliveredAt && s.estimatedDeliveryAt && s.estimatedDeliveryAt < new Date()).length;

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Shipments & tracking" description="Track every parcel of your orders. Labels are downloadable once the store owner has booked the parcel." />

        <section aria-label="Shipment summary" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          {STAGES.map((stage) => (
            <div key={stage} className="border border-[#B99A68]/20 bg-[#111110] p-5 transition duration-300 hover:-translate-y-1 hover:border-[#D9BD8D]/70 hover:bg-[#171512]">
              <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">{label(stage)}</p>
              <p className="mt-3 font-display text-3xl tabular-nums">{countFor(stage)}</p>
            </div>
          ))}
          <div className="border border-[#B99A68]/20 bg-[#111110] p-5 transition duration-300 hover:-translate-y-1 hover:border-[#D9BD8D]/70 hover:bg-[#171512]">
            <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Past estimate</p>
            <p className="mt-3 font-display text-3xl tabular-nums text-[#E7C990]">{delayed}</p>
          </div>
        </section>

        <section className={panel} aria-label="Shipment list">
          {shipments.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-xs">
                <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]"><tr><th className="pb-3 pr-4">Order</th><th className="pb-3 pr-4">Courier</th><th className="pb-3 pr-4">Tracking no.</th><th className="pb-3 pr-4">Status</th><th className="pb-3 pr-4">Shipped</th><th className="pb-3 pr-4">Expected</th><th className="pb-3 text-right">Label</th></tr></thead>
                <tbody>
                  {shipments.map((s) => {
                    const sub = subId.get(s.orderId);
                    return (
                      <tr key={s.id} className="border-t border-white/10 align-top transition hover:bg-white/[0.03]">
                        <td className="py-3 pr-4"><Link href={`/seller/orders?order=${orderNo.get(s.orderId) ?? ""}`} className="text-[#E7DCCB] underline-offset-4 hover:underline">{orderNo.get(s.orderId) ?? "—"}</Link></td>
                        <td className="py-3 pr-4 text-[#A7A198]">{s.courier ?? "—"}</td>
                        <td className="py-3 pr-4 text-[#A7A198]">{s.trackingUrl ? <a href={s.trackingUrl} target="_blank" rel="noreferrer" className="text-[#E7C990] hover:underline">{s.trackingNumber ?? "Track"}</a> : (s.trackingNumber ?? "Pending")}</td>
                        <td className="py-3 pr-4 text-[#C9A46B]">{label(s.status)}</td>
                        <td className="py-3 pr-4 text-[#A7A198]">{s.shippedAt ? dayLabel(s.shippedAt) : "—"}</td>
                        <td className="py-3 pr-4 text-[#A7A198]">{s.deliveredAt ? `Delivered ${dayLabel(s.deliveredAt)}` : s.estimatedDeliveryAt ? dayLabel(s.estimatedDeliveryAt) : "—"}</td>
                        <td className="py-3 text-right">{s.labelUrl && sub ? <a href={`/api/seller/labels/${sub}`} target="_blank" rel="noreferrer" className="border border-[#B99A68]/40 px-3 py-1.5 text-[#E7C990] transition hover:bg-[#B99A68]/15">Download</a> : <span className="text-[#777168]">Not ready</span>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : <p className="py-8 text-center text-sm text-[#777168]">No shipments yet. Parcels appear here once your orders are packed and booked.</p>}
        </section>
      </div>
    </main>
  );
}
