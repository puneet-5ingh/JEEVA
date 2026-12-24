import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DisputesManager from "@/components/admin/DisputesManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Disputes", robots: { index: false, follow: false } };

export default async function DisputesPage() {
  if (!(await getOwnerSession())) {
    redirect((await getAdminSession()) ? "/admin/staff-home?denied=1" : "/admin/login?next=%2Fadmin%2Fdisputes");
  }
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader
        eyebrow="Orders & customers"
        title="Disputes"
        description="Problems buyers report after an order ships: not received, damaged, wrong item. The seller replies within 48 hours, then you decide. Refund decisions are paid from the order page."
      />
      <DisputesManager />
    </main>
  );
}
