import type { Metadata } from "next";
import { db } from "@/lib/db";
import { NotLinked, PageHeader, dayLabel, panel, resolveSellerPage } from "@/lib/seller-page";
import SellerNotificationsList from "@/components/seller/SellerNotificationsList";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Notifications · JEEVA Seller", robots: { index: false, follow: false } };

export default async function SellerNotificationsPage() {
  const seller = await resolveSellerPage("/seller/notifications");
  if (!seller) return <NotLinked />;

  const scope = { audience: "SELLER", data: { path: ["sellerId"], equals: seller.id } } as const;
  const [items, unread] = await Promise.all([
    db.notification.findMany({ where: scope, orderBy: { createdAt: "desc" }, take: 60, select: { id: true, type: true, title: true, body: true, createdAt: true, readAt: true } }),
    db.notification.count({ where: { ...scope, readAt: null } }),
  ]);

  return (
    <main className="mx-auto max-w-[1100px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Notifications" description="Order, label and approval updates for your store. Only your own updates appear here." />
        <section className={panel} aria-label="Notification list">
          <SellerNotificationsList
            unread={unread}
            initial={items.map((n) => ({ id: n.id, type: n.type, title: n.title, body: n.body, createdAt: dayLabel(n.createdAt), read: !!n.readAt }))}
          />
        </section>
      </div>
    </main>
  );
}
