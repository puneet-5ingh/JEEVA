import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import SizeGuidesManager from "@/components/admin/SizeGuidesManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Size guides", robots: { index: false, follow: false } };

export default async function Page() {
  if (!(await getOwnerSession())) redirect((await getAdminSession()) ? "/admin/staff-home?denied=1" : "/admin/login?next=%2Fadmin%2Fsize-guides");
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Catalogue" title="Size guides" description="One measurement table per category, shown on every product page in that category." />
      <SizeGuidesManager />
    </main>
  );
}
