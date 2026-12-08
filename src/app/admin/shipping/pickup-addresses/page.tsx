import Link from "next/link";
import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import PickupAddressManager from "@/components/admin/PickupAddressManager";

export const dynamic = "force-dynamic";

export default async function PickupAddressesPage() {
  const owner = await getOwnerSession();

  if (!owner) {
    redirect("/admin/login?next=%2Fadmin%2Fshipping%2Fpickup-addresses");
  }

  return (
    <main className="min-h-screen bg-[#090909] text-[#F5F0E7]">
      <header className="border-b border-[#B99A68]/25">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-6">
          <div>
            <Link href="/admin" className="font-display text-3xl tracking-[0.2em]">
              JEEVA
            </Link>
            <p className="mt-1 text-[10px] uppercase tracking-[0.28em] text-[#B99A68]">
              Shipping administration
            </p>
          </div>
          <Link
            href="/admin/orders"
            className="border border-[#49433A] px-4 py-2 text-xs uppercase tracking-[0.14em] text-[#D8CCB9] hover:border-[#B99A68]"
          >
            Manage orders
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-5 py-10">
        <div className="mb-9">
          <Link
            href="/admin"
            className="text-xs text-[#A7A198] hover:text-[#D9BD8D]"
          >
            ← Owner dashboard
          </Link>
          <p className="mb-2 mt-7 text-xs uppercase tracking-[0.25em] text-[#B99A68]">
            Shipping settings
          </p>
          <h1 className="font-display text-4xl sm:text-5xl">
            Pickup addresses
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-[#A7A198]">
            Manage the verified addresses used as parcel collection origins.
            Your saved address details are kept in the JEEVA database.
          </p>
        </div>

        <PickupAddressManager />

        <p className="mt-12 border-t border-[#B99A68]/20 pt-5 text-xs text-[#777168]">
          JEEVA private administration · Only the store owner can manage pickup addresses.
        </p>
      </div>
    </main>
  );
}
