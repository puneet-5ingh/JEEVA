import type { Metadata } from "next";
import { NotLinked, PageHeader, panel, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Help · JEEVA Seller", robots: { index: false, follow: false } };

const FAQ = [
  { q: "How do I fulfil an order?", a: "Open Orders, accept the new sub-order, pack it, then mark it Ready to ship. The store owner books the courier pickup." },
  { q: "Where do I get the shipping label?", a: "Once the store owner has booked the parcel, the label appears under Orders and Shipments. You receive an email with a link when it is ready." },
  { q: "Why can't I see the commission rate?", a: "Commission is set by JEEVA. You see the amount deducted in Finance & earnings, but not the rate or any other seller's data." },
  { q: "When are payouts made?", a: "Payouts are approved and released by JEEVA. Your available balance and pending payouts are shown in Finance and Payouts." },
  { q: "How do returns work?", a: "Customers request returns, and JEEVA reviews them under its return policy. Track each request under Returns." },
  { q: "Why is my product awaiting approval?", a: "New and edited products are checked by JEEVA before they go live. Any notes from the review appear under Product approval." },
  { q: "What do the stock filters do?", a: "Click a stock card in Inventory to filter by SKUs, on-hand units, reserved, low stock or out of stock." },
] as const;

export default async function HelpPage() {
  const seller = await resolveSellerPage("/seller/help");
  if (!seller) return <NotLinked />;
  return (
    <main className="mx-auto max-w-[1100px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Help & documentation" description="Short answers to common questions about running your store on JEEVA." />
        <section className="space-y-4">
          {FAQ.map((item) => (
            <details key={item.q} className={`${panel} group`}>
              <summary className="cursor-pointer list-none font-display text-lg text-[#F5F0E7] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C990]">
                {item.q}
              </summary>
              <p className="mt-3 text-sm text-[#A7A198]">{item.a}</p>
            </details>
          ))}
        </section>
      </div>
    </main>
  );
}
