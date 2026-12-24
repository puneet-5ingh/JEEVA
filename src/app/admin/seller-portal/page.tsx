import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import { getSellerPortalSettings } from "@/lib/seller-portal-settings";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import SellerPortalToggles from "@/components/admin/SellerPortalToggles";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seller portal", robots: { index: false, follow: false } };

export default async function SellerPortalPage() {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Fseller-portal");
  const settings = await getSellerPortalSettings();
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Suppliers & sellers" title="Seller portal" description="Turn the seller portal and new product submissions on or off. Owner only." />
      <section className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-5">
        <SellerPortalToggles initial={settings} />
      </section>
    </main>
  );
}
