import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { FestivalAnimationManagerPanel } from "@/components/admin/FestivalAnimationManagerPanel";

export const dynamic = "force-dynamic";
export const metadata = { title: "Festival animations · JEEVA Admin", robots: { index: false, follow: false } };

// Owner only, same as the Storefront studio. Festival animations change what customers see on the storefront.
export default async function FestivalAnimationsPage() {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Ffestival-animations");
  return (
    <main className="mx-auto min-h-screen max-w-[1600px] space-y-8 bg-[#090909] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader divider={false} eyebrow="Storefront" title="Festival animations" description="Create, preview, publish and schedule festival animations for the storefront. Drafts stay hidden until you publish." />
      <FestivalAnimationManagerPanel />
    </main>
  );
}
