import { redirect } from "next/navigation";
import Link from "next/link";
import { getOwnerSession } from "@/lib/owner-auth";
import PickupAddressManager from "@/components/admin/PickupAddressManager";
import ShiprocketPickupSync from "@/components/admin/ShiprocketPickupSync";
import AdminPageHeader from "@/components/admin/AdminPageHeader";

export const dynamic = "force-dynamic";

export default async function PickupAddressesPage() {
  const owner = await getOwnerSession();
  if (!owner) {
    redirect("/admin/login?next=%2Fadmin%2Fshipping%2Fpickup-addresses");
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-10 text-[#F5F0E7] sm:px-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-[11px] uppercase tracking-[0.16em] text-[#8F887E]">
        <Link href="/admin" className="hover:text-[#E7C990]">Dashboard</Link>
        <span aria-hidden="true" className="mx-2">/</span>
        <Link href="/admin/shipping" className="hover:text-[#E7C990]">Shipping</Link>
        <span aria-hidden="true" className="mx-2">/</span>
        <span className="text-[#C9C1B5]">Pickup addresses</span>
      </nav>

      <AdminPageHeader
        eyebrow="Shipping settings"
        title="Pickup addresses"
        description="Manage the verified addresses used as parcel collection origins. Your saved address details are kept in the JEEVA database."
        actions={
          <Link href="/admin/orders" className="border border-[#B99A68]/40 px-4 py-2.5 text-[11px] uppercase tracking-[0.14em] text-[#D9BD8D] transition hover:border-[#E7C990]">
            Manage orders
          </Link>
        }
      />

      <ShiprocketPickupSync />

      <PickupAddressManager />

      <p className="mt-12 border-t border-[#B99A68]/20 pt-5 text-xs text-[#777168]">
        JEEVA private administration · Only the store owner can manage pickup addresses.
      </p>
    </main>
  );
}
