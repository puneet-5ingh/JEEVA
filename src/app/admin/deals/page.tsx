import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import DealsManager from "@/components/admin/DealsManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deals & flash sales", robots: { index: false, follow: false } };

export default async function DealsPage() {
  if (!(await getOwnerSession())) redirect((await getAdminSession()) ? "/admin/staff-home?denied=1" : "/admin/login?next=%2Fadmin%2Fdeals");
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Marketing" title="Deals & flash sales" description="Time-limited discounts on chosen products, with a live countdown on the product page. The same price is used in the cart and at checkout." />
      <DealsManager />
    </main>
  );
}
