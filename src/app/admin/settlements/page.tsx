import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import SettlementReconcileClient from "@/components/admin/SettlementReconcileClient";

export const metadata = { title: "Settlements" };

export const dynamic = "force-dynamic";

export default async function SettlementsPage() {
  if (!await getOwnerSession()) redirect("/admin/login?next=%2Fadmin%2Fsettlements");
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="Finance"
        title="Razorpay settlement check"
        description="Upload a settlement CSV exported from the Razorpay dashboard. Each row is matched to the shop's payments and refunds. The file is checked in memory and is not stored."
      />
      <SettlementReconcileClient />
    </main>
  );
}
