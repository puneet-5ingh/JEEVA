import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import SellerApplicationsManager from "@/components/admin/SellerApplicationsManager";

export const metadata = { title: "Seller applications" };

export const dynamic = "force-dynamic";

export default async function SellerApplicationsPage() {
  const owner = await getOwnerSession();
  if (!owner) {
    const actor = await getAdminSession();
    redirect(actor ? "/admin/staff-home?denied=1" : "/admin/login?next=/admin/seller-applications");
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <header>
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Suppliers</p>
        <h1 className="mt-2 font-display text-3xl">Seller applications</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#A7A198]">
          Review seller applications. Approval creates the supplier profile and its first pickup address. Bank details are visible only as the last four digits here.
        </p>
      </header>
      <SellerApplicationsManager />
    </div>
  );
}
