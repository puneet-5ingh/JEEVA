import type { Metadata } from "next";
import SellerDashboard from "@/components/seller/SellerDashboard";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: "Seller dashboard · JEEVA Seller" }, robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const params = await searchParams;
  return <SellerDashboard days={Number(params.range) || 30} />;
}
