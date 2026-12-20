import type { ReactNode } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import SellerSidebar from "@/components/seller/SellerSidebar";

// Seller console shell. Sidebar counters are computed on the server for this seller only.
export default async function SellerLayout({ children }: { children: ReactNode }) {
  const customer = await getCustomerSession();
  const seller = customer ? await db.seller.findUnique({ where: { userId: customer.id }, select: { id: true, name: true, businessName: true } }) : null;
  const sellerName = seller?.businessName || seller?.name || "";
  const istHour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  const greeting = istHour >= 5 && istHour < 12 ? "Good morning" : istHour >= 12 && istHour < 17 ? "Good afternoon" : istHour >= 17 && istHour < 21 ? "Good evening" : "Good night";

  let counts: Record<string, number> = {};
  if (seller) {
    const [newOrders, dispatch, lowStock, unread] = await Promise.all([
      db.sellerSubOrder.count({ where: { sellerId: seller.id, status: "NEW" } }),
      db.sellerSubOrder.count({ where: { sellerId: seller.id, status: { in: ["ACCEPTED", "PACKED", "READY_TO_SHIP"] } } }),
      db.productVariant.findMany({ where: { isActive: true, product: { sellerId: seller.id } }, select: { stock: true, lowStockThreshold: true }, take: 500 }).then((rows) => rows.filter((r) => r.stock <= r.lowStockThreshold).length),
      db.notification.count({ where: { audience: "SELLER", readAt: null, data: { path: ["sellerId"], equals: seller.id } } }),
    ]);
    counts = { newOrders, dispatch, lowStock, unread };
  }

  return (
    <div className="min-h-screen bg-[#090909] text-[#F5F0E7] lg:flex">
      <SellerSidebar sellerName={sellerName} greeting={greeting} counts={counts} />
      <a href="#seller-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[#E7C990] focus:px-4 focus:py-2 focus:text-black">Skip to content</a>
      <div id="seller-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">{children}</div>
      <span className="sr-only"><Link href="/seller">Seller home</Link></span>
    </div>
  );
}
