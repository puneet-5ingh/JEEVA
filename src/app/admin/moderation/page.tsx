import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import ModerationManager from "@/components/admin/ModerationManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Reviews & reports", robots: { index: false, follow: false } };

export default async function ModerationPage() {
  if (!(await getOwnerSession())) {
    redirect((await getAdminSession()) ? "/admin/staff-home?denied=1" : "/admin/login?next=%2Fadmin%2Fmoderation");
  }
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Trust & moderation" title="Reviews & reports" description="Approve buyer reviews before they go live, and act on listings or reviews that buyers report." />
      <ModerationManager />
    </main>
  );
}
