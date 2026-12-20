import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import OwnerIntelligenceWorkbench from "@/components/admin/OwnerIntelligenceWorkbench";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

export const dynamic = "force-dynamic";

function indiaDayStart(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return new Date(parts + "T00:00:00+05:30");
}

export default async function OwnerIntelligencePage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fintelligence");

  const today = indiaDayStart(new Date());
  const yesterday = new Date(today.getTime() - 86400000);
  const [topItems, pendingRefunds, returnsPending, lowStockRows, lateShipments, failedNotifications, yesterdayOrders, yesterdayRevenue] = await Promise.all([
    db.orderItem.groupBy({
      by: ["productId"],
      where: { order: { placedAt: { gte: new Date(today.getTime() - 30 * 86400000), lt: today }, payments: { some: { status: "CAPTURED" } } } },
      _sum: { quantity: true }, orderBy: { _sum: { quantity: "desc" } }, take: 500,
    }),
    db.refund.count({ where: { status: "PENDING" } }),
    db.returnRequest.count({ where: { status: "REQUESTED" } }),
    db.productVariant.findMany({ where: { isActive: true, product: { status: "ACTIVE", deletedAt: null } }, select: { stock: true, lowStockThreshold: true } }),
    db.shipment.count({ where: { estimatedDeliveryAt: { lt: new Date() }, status: { notIn: ["DELIVERED", "RETURNED_TO_SENDER", "FAILED"] } } }),
    db.notification.count({ where: { audience: "OWNER", status: "FAILED" } }),
    db.order.count({ where: { placedAt: { gte: yesterday, lt: today } } }),
    db.payment.aggregate({ where: { status: "CAPTURED", capturedAt: { gte: yesterday, lt: today } }, _sum: { amount: true } }),
  ]);

  const productIds = topItems.map((item) => item.productId);
  const products = productIds.length ? await db.product.findMany({ where: { id: { in: productIds } }, select: { id: true, title: true, category: { select: { name: true } } } }) : [];
  const productMap = new Map(products.map((product) => [product.id, product]));
  const forecast = topItems.slice(0, 8).map((item) => {
    const product = productMap.get(item.productId);
    const units30d = item._sum.quantity ?? 0;
    return { product: product?.title ?? "Product", category: product?.category.name ?? "Uncategorised", units30d, dailyAverage: Number((units30d / 30).toFixed(2)), next30dEstimate: Math.round(units30d) };
  });
  const categoryMap = new Map<string, number>();
  for (const item of topItems) {
    const category = productMap.get(item.productId)?.category.name ?? "Uncategorised";
    categoryMap.set(category, (categoryMap.get(category) ?? 0) + (item._sum.quantity ?? 0));
  }
  const categories = [...categoryMap.entries()].map(([category, units]) => ({ category, units })).sort((a, b) => b.units - a.units).slice(0, 8);

  return <main className="min-h-screen bg-[#090909] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
    <div className="mx-auto max-w-[1600px] space-y-8">
      <AdminPageHeader eyebrow={"JEEVA · Owner intelligence"} title={"Business intelligence centre"} description={"Operational signals, historical demand, scenario planning and a daily owner report in one workspace."} />
      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${(pendingRefunds + returnsPending + lateShipments + failedNotifications) ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}>
        <span>{(pendingRefunds + returnsPending + lateShipments + failedNotifications) ? `${pendingRefunds} refunds pending · ${returnsPending} returns to decide · ${lateShipments} late shipments · ${failedNotifications} failed owner alerts` : "Nothing needs owner action in these signals"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · intelligence</span>
      </section>

      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111110] to-[#111110] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Intelligence brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
          Yesterday: {yesterdayOrders} orders, ₹{Number(yesterdayRevenue._sum.amount ?? 0).toLocaleString("en-IN")} captured · {forecast.length} forecast products · {categories.length} categories ranked · {lowStockRows.filter((variant) => variant.stock <= variant.lowStockThreshold).length} low-stock variants.
        </p>
      </section>

      <OwnerIntelligenceWorkbench
        forecast={forecast}
        categories={categories}
        report={{
          date: new Intl.DateTimeFormat("en-IN", { dateStyle: "full", timeZone: "Asia/Kolkata" }).format(yesterday),
          orders: yesterdayOrders,
          capturedRevenue: Number(yesterdayRevenue._sum.amount ?? 0),
          refundsPending: pendingRefunds,
          returnsPending,
          lowStock: lowStockRows.filter((variant) => variant.stock <= variant.lowStockThreshold).length,
          lateShipments,
          failedNotifications,
        }}
      />
      <p className="border-t border-[#B99A68]/15 pt-4 text-[10px] leading-5 text-[#716B62]">All forecasts are simple historical baselines. Contribution simulations exclude costs not entered. No external AI model or scheduled report sender is connected by this page.</p>
    </div>
  </main>;
}
