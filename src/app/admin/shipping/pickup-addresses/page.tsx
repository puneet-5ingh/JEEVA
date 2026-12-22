import { redirect } from "next/navigation";
import Link from "next/link";
import { getOwnerSession } from "@/lib/owner-auth";
import PickupAddressManager from "@/components/admin/PickupAddressManager";
import ShiprocketPickupSync from "@/components/admin/ShiprocketPickupSync";
import AdminPageHeader from "@/components/admin/AdminPageHeader";
import { db } from "@/lib/db";

export const metadata = { title: "Pickup addresses" };

export const dynamic = "force-dynamic";

export default async function PickupAddressesPage() {
  const owner = await getOwnerSession();
  if (!owner) {
    redirect("/admin/login?next=%2Fadmin%2Fshipping%2Fpickup-addresses");
  }

  const addresses = await db.pickupAddress.findMany({
    select: { isActive: true, sellerId: true, shiprocketPickupLocation: true },
  });
  const sellerAddresses = addresses.filter((address) => Boolean(address.sellerId));
  const activeSeller = sellerAddresses.filter((address) => address.isActive);
  const needsSetup = activeSeller.filter((address) => !address.shiprocketPickupLocation).length;
  const ready = activeSeller.length - needsSetup;
  const storeHidden = addresses.length - sellerAddresses.length;

  return (
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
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

      <section
        aria-live="polite"
        className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${needsSetup ? "border-[#E7C990]/40 bg-[#1A1710] text-[#F5F0E7]" : "border-emerald-700/40 bg-[#0F1A12] text-emerald-100"}`}
      >
        <span>
          {needsSetup
            ? `${needsSetup} seller pickup ${needsSetup === 1 ? "address needs" : "addresses need"} Shiprocket setup`
            : "All active seller pickup addresses are ready for booking"}
        </span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Seller addresses only</span>
      </section>

      <section className="mt-4 border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111110] to-[#111110] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Owner brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">
          {sellerAddresses.length} seller pickup {sellerAddresses.length === 1 ? "address" : "addresses"} saved · {ready} ready for booking · {needsSetup} need Shiprocket setup · {storeHidden} store {storeHidden === 1 ? "address" : "addresses"} kept hidden.
        </p>
      </section>

      <section className="mb-8 mt-8">
        <div className="mb-3 flex items-end justify-between">
          <h2 className="font-display text-2xl">Pickup health</h2>
          <span className="text-[10px] uppercase tracking-widest text-[#777168]">Seller addresses · live</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Seller addresses", sellerAddresses.length, "Saved at seller approval"],
            ["Active", activeSeller.length, "Used as collection origin"],
            ["Ready for booking", ready, "Linked to a Shiprocket location"],
            ["Needs setup", needsSetup, needsSetup ? "Create in Shiprocket below" : "Nothing pending"],
          ].map(([label, value, hint]) => (
            <div key={String(label)} className="border border-[#B99A68]/20 bg-[#111110] p-4">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#A7A198]">{label}</p>
              <p className={`mt-2 font-display text-2xl ${label === "Needs setup" && needsSetup ? "text-[#E7C990]" : "text-[#F5F0E7]"}`}>{value}</p>
              <p className="mt-2 text-[11px] text-[#777168]">{hint}</p>
            </div>
          ))}
        </div>
      </section>

      <ShiprocketPickupSync />

      <PickupAddressManager />

      <p className="mt-12 border-t border-[#B99A68]/20 pt-5 text-xs text-[#777168]">
        JEEVA private administration · Only the store owner can manage pickup addresses.
      </p>
    </main>
  );
}
