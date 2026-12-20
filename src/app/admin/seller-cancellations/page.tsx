import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import SellerCancellationList from "@/components/admin/SellerCancellationList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seller cancellations · JEEVA Admin", robots: { index: false, follow: false } };

export default async function SellerCancellationsPage() {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Fseller-cancellations");
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="Orders"
        title="Seller cancellation requests"
        description="Sellers can ask to cancel an order they cannot fulfil. Approving cancels the whole customer order, including other sellers' items, and restores stock. Declining lets the seller ask again."
      />
      <SellerCancellationList />
    </main>
  );
}
