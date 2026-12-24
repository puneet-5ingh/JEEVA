import type { ReactNode } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import SellerSidebar from "@/components/seller/SellerSidebar";

export const metadata = {
  title: { template: "%s · JEEVA Seller", default: "JEEVA Seller" },
  robots: { index: false, follow: false },
};

// Shown instead of the seller console to anyone who is not an approved seller: no sidebar, no seller pages.
function SellerAccessGate({ eyebrow, title, text, primary, secondary }: {
  eyebrow: string; title: string; text: string;
  primary: { href: string; label: string }; secondary?: { href: string; label: string };
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#EFEFEF] px-5 py-16 text-[#0A0A0A]">
      <div className="w-full max-w-xl border border-[#0A0A0A]/30 bg-gradient-to-b from-[#FFFFFF] to-[#FFFFFF] p-8 text-center sm:p-12">
        <p className="font-display text-3xl tracking-[0.3em] text-[#0A0A0A]">JEEVA</p>
        <p className="mt-6 text-[10px] uppercase tracking-[0.3em] text-[#0A0A0A]">{eyebrow}</p>
        <h1 className="mt-3 font-display text-3xl sm:text-4xl">{title}</h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-6 text-[#5C5C5C]">{text}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href={primary.href} className="bg-[#0A0A0A] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-[#0A0A0A]">{primary.label}</Link>
          {secondary && <Link href={secondary.href} className="border border-[#0A0A0A]/40 px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10">{secondary.label}</Link>}
        </div>
      </div>
    </main>
  );
}

// Seller console shell. Sidebar counters are computed on the server for this seller only.
export default async function SellerLayout({ children }: { children: ReactNode }) {
  const customer = await getCustomerSession();
  const seller = customer ? await db.seller.findUnique({ where: { userId: customer.id }, select: { id: true, name: true, businessName: true, status: true } }) : null;

  // Only an approved (ACTIVE) seller sees the console. Everyone else gets a clear next step instead.
  if (!customer) {
    return <SellerAccessGate eyebrow="Seller panel" title="Sign in to continue" text="The seller panel is for approved JEEVA sellers. Sign in with the account you used to apply." primary={{ href: "/account/login", label: "Sign in" }} secondary={{ href: "/sell", label: "Sell on JEEVA" }} />;
  }
  if (!seller || seller.status !== "ACTIVE") {
    const application = seller ? null : await db.sellerApplication.findFirst({ where: { userId: customer.id }, orderBy: { createdAt: "desc" }, select: { status: true } });
    if (seller) {
      return <SellerAccessGate eyebrow="Seller account" title="Your seller account is paused" text="Your seller account is not active right now, so the seller panel is closed. Please contact the JEEVA team for help." primary={{ href: "/support", label: "Contact JEEVA" }} secondary={{ href: "/", label: "Back to store" }} />;
    }
    if (application?.status === "PENDING") {
      return <SellerAccessGate eyebrow="Application under review" title="We are reviewing your application" text="The seller panel opens as soon as JEEVA approves your application. You can view or edit what you submitted meanwhile." primary={{ href: "/sell", label: "View my application" }} secondary={{ href: "/", label: "Back to store" }} />;
    }
    return <SellerAccessGate eyebrow="Seller panel" title="You do not have a seller account yet" text="Sell your products to customers across India on JEEVA. Apply once with your business, GST, pickup and bank details; our team reviews every application." primary={{ href: "/sell", label: application?.status === "REJECTED" ? "Apply again" : "Apply to sell on JEEVA" }} secondary={{ href: "/", label: "Back to store" }} />;
  }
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
    <div className="min-h-screen bg-[#EFEFEF] text-[#0A0A0A] lg:flex">
      <SellerSidebar sellerName={sellerName} greeting={greeting} counts={counts} />
      <a href="#seller-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[#0A0A0A] focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      <div id="seller-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none">{children}</div>
      <span className="sr-only"><Link href="/seller">Seller home</Link></span>
    </div>
  );
}
