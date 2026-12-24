import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import BrandsManager from "@/components/admin/BrandsManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Brands", robots: { index: false, follow: false } };

export default async function BrandsPage() {
  if (!(await getOwnerSession())) redirect((await getAdminSession()) ? "/admin/staff-home?denied=1" : "/admin/login?next=%2Fadmin%2Fbrands");
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Catalogue" title="Brands" description="Create and manage brands. Products pick their brand in the product editor; a brand in use cannot be deleted." />
      <BrandsManager />
    </main>
  );
}
