import type { Metadata } from "next";
import SellerFulfilmentClient from "@/components/seller/SellerFulfilmentClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Orders · JEEVA Seller", robots: { index: false, follow: false } };

// Same layout as the Inventory page. The fulfilment list is the single source for this page,
// so the older "Recent orders" list that repeated it has been removed.
export default function Page() {
  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Seller portal</p>
          <h1 className="mt-2 font-display text-4xl text-[#F5F0E7]">Orders</h1>
          <p className="mt-2 max-w-3xl text-sm text-[#A7A198]">Accept, pack and mark your orders ready for dispatch. Cancellation is a request; the store owner decides.</p>
        </div>
        <span className="mt-8 inline-flex shrink-0 items-center gap-2 self-start border border-emerald-400/50 bg-emerald-400/10 px-4 py-2 text-[10px] uppercase tracking-[0.22em] text-emerald-300">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            Approved seller
          </span>
        </div>
        <SellerFulfilmentClient />
      </div>
    </main>
  );
}
