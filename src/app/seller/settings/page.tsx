import type { Metadata } from "next";
import Link from "next/link";
import { NotLinked, PageHeader, panel, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Settings · JEEVA Seller", robots: { index: false, follow: false } };

const SECTIONS = [
  { href: "/seller/store", title: "Store profile", text: "Business name, contact email and phone. Tax and bank details are shown masked." },
  { href: "/seller/notifications", title: "Notifications", text: "Order, label and approval updates for your store." },
  { href: "/seller/payouts", title: "Payouts", text: "Payout history and the status of each transfer." },
  { href: "/seller/security", title: "Security", text: "Devices currently signed in to your account." },
  { href: "/seller/help", title: "Help & documentation", text: "How orders, dispatch, returns and payouts work." },
] as const;

export default async function SettingsPage() {
  const seller = await resolveSellerPage("/seller/settings");
  if (!seller) return <NotLinked />;
  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Settings" description="Manage your store profile, alerts and account security." />
        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {SECTIONS.map((s) => (
            <Link key={s.href} href={s.href} className={`${panel} block transition duration-300 hover:-translate-y-1 hover:border-[#D9BD8D]/70 hover:bg-[#171512] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C990]`}>
              <h2 className="font-display text-xl">{s.title}</h2>
              <p className="mt-2 text-sm text-[#A7A198]">{s.text}</p>
            </Link>
          ))}
        </section>
      </div>
    </main>
  );
}
