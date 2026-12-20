import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCustomerSession } from "@/lib/customer-auth";
import SellerInventoryClient from "@/components/seller/SellerInventoryClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Inventory · JEEVA Seller", robots: { index: false, follow: false } };

export default async function SellerInventoryPage() {
  if (!(await getCustomerSession())) redirect("/account/login?next=%2Fseller%2Finventory");
  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <SellerInventoryClient />
    </main>
  );
}
