import type { Metadata } from "next";
import SellerPortalView from "@/components/seller/SellerPortalView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Daily sales · JEEVA Seller", robots: { index: false, follow: false } };

export default function Page() {
  return <SellerPortalView only="sales" />;
}
