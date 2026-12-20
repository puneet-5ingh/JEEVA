import type { Metadata } from "next";
import { PaymentReturnClient } from "@/components/shop/PaymentReturnClient";

export const metadata: Metadata = {
  title: "Payment status",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/**
 * Landing page after a payment attempt. The query string is never
 * trusted for payment success; the client asks the server, which verifies
 * with the provider.
 */
export default async function CheckoutReturnPage({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const ref = (await searchParams).ref ?? "";
  return <PaymentReturnClient statusRef={ref.slice(0, 600)} />;
}
