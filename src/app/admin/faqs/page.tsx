import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import FaqsManager from "@/components/admin/FaqsManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Help & FAQ", robots: { index: false, follow: false } };

export default async function Page() {
  if (!(await getOwnerSession())) redirect((await getAdminSession()) ? "/admin/staff-home?denied=1" : "/admin/login?next=%2Fadmin%2Ffaqs");
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Customers" title="Help & FAQ" description="Questions and answers shown on the Help page, below the built-in answers." />
      <FaqsManager />
    </main>
  );
}
