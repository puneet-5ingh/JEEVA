import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import SellerCommissionManager from "@/components/admin/SellerCommissionManager";

export const metadata = { title: "Seller commissions" };

export const dynamic = "force-dynamic";

export default async function SellerCommissionsPage() {
  const owner = await getOwnerSession();
  if (!owner) {
    const actor = await getAdminSession();
    redirect(actor ? "/admin/staff-home?denied=1" : "/admin/login?next=/admin/seller-commissions");
  }

  return (
    <div className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <header>
        <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Suppliers</p>
        <h1 className="mt-2 font-display text-3xl">Category commission defaults</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#A7A198]">
          Default commission for each category. It applies to a supplier or product that has no commission of its own. Priority: product, then supplier, then category, then 0%.
        </p>
      </header>
      <SellerCommissionManager />
    </div>
  );
}
