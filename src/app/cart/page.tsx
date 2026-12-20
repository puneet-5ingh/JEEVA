import CartClient from "@/components/shop/CartClient";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your bag", robots: { index: false, follow: false } };

export default function CartPage() {
  return <CartClient />;
}

