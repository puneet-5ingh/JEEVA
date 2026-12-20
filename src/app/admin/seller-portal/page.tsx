import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import { getSellerPortalSettings } from "@/lib/seller-portal-settings";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import SellerPortalToggles from "@/components/admin/SellerPortalToggles";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seller portal · JEEVA Admin", robots: { index: false, follow: false } };

export default async function SellerPortalPage() {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Fseller-portal");
  const settings = await getSellerPortalSettings();
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Suppliers & sellers" title="Seller portal" description="Turn the seller portal and new product submissions on or off. Owner only." />
      <section className="border border-[#B99A68]/20 bg-[#111110] p-5">
        <SellerPortalToggles initial={settings} />
      </section>
    </main>
  );
}
