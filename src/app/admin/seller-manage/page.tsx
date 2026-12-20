import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import SellerManageClient from "@/components/admin/SellerManageClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Seller management · JEEVA Admin", robots: { index: false, follow: false } };

export default async function SellerManagePage() {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Fseller-manage");
  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <AdminPageHeader eyebrow="Suppliers & sellers" title="Seller management" description="See every seller, their details and the products they added. Activate or deactivate sellers, and approve, archive or restore their products. Owner only." />
      <SellerManageClient />
    </main>
  );
}
