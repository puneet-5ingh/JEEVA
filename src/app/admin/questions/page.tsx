import { redirect } from "next/navigation";
import { getAdminSession, getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import QuestionsManager from "@/components/admin/QuestionsManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer Q&A", robots: { index: false, follow: false } };

export default async function QuestionsPage() {
  if (!(await getOwnerSession())) redirect((await getAdminSession()) ? "/admin/staff-home?denied=1" : "/admin/login?next=%2Fadmin%2Fquestions");
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Catalogue" title="Customer Q&A" description="Questions buyers ask on product pages. Sellers answer their own; you answer for JEEVA's own products, correct answers and hide abuse. Only answered questions show on the store." />
      <QuestionsManager />
    </main>
  );
}
