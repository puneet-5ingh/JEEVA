import type { Metadata } from "next";
import { CheckoutClient } from "@/components/shop/CheckoutClient";

export const metadata: Metadata = {
  title: "Checkout",
  robots: { index: false, follow: false },
  description: "Enter your delivery details for your JEEVA order.",
};

export const dynamic = "force-dynamic";

export default function CheckoutPage() {
  return <CheckoutClient />;
}
