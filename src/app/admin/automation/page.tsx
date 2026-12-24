import { redirect } from "next/navigation";
import Link from "next/link";
import { getOwnerSession } from "@/lib/owner-auth";
import ShipAutomationPanel from "@/components/admin/ShipAutomationPanel";

export const metadata = { title: "Shipping automation" };

export const dynamic = "force-dynamic";

export default async function ShippingAutomationPage() {
  const owner = await getOwnerSession();
  if (!owner) redirect("/admin/login?next=%2Fadmin%2Fautomation");

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-[11px] uppercase tracking-[0.16em] text-[#5C5C5C]">
        <Link href="/admin" className="hover:text-[#0A0A0A]">Dashboard</Link>
        <span aria-hidden="true" className="mx-2">/</span>
        <span className="text-[#333333]">Shipping automation</span>
      </nav>
      <div><p className="text-[10px] uppercase tracking-[0.24em] text-[#0A0A0A]">Shipping settings</p><h1 className="mt-2 font-display text-4xl text-[#0A0A0A]">Shipping automation</h1></div>
      <div>
        <ShipAutomationPanel />
      </div>
    </main>
  );
}
