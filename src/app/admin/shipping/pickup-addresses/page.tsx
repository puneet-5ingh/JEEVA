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
    <main className="mx-auto max-w-[1600px] space-y-8 px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-[11px] uppercase tracking-[0.16em] text-[#5C5C5C]">
        <Link href="/admin" className="hover:text-[#0A0A0A]">Dashboard</Link>
        <span aria-hidden="true" className="mx-2">/</span>
        <Link href="/admin/shipping" className="hover:text-[#0A0A0A]">Shipping</Link>
        <span aria-hidden="true" className="mx-2">/</span>
        <span className="text-[#333333]">Pickup addresses</span>
      </nav>

      <AdminPageHeader
        eyebrow="Shipping settings"
        title="Pickup addresses"
        description="Manage the verified addresses used as parcel collection origins. Your saved address details are kept in the JEEVA database."
        actions={
          <Link href="/admin/orders" className="border border-[#0A0A0A]/40 px-4 py-2.5 text-[11px] uppercase tracking-[0.14em] text-[#0A0A0A] transition hover:border-[#0A0A0A]">
            Manage orders
          </Link>
        }
      />

      <section
        aria-live="polite"
        className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${needsSetup ? "border-[#0A0A0A]/40 bg-[#F5F5F5] text-[#0A0A0A]" : "border-emerald-700/40 bg-[#F5F5F5] text-emerald-800"}`}
      >
        <span>
          {needsSetup
            ? `${needsSetup} seller pickup ${needsSetup === 1 ? "address needs" : "addresses need"} Shiprocket setup`
            : "All active seller pickup addresses are ready for booking"}
        </span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]">Seller addresses only</span>
      </section>

      <section className="mt-4 border border-[#0A0A0A]/25 bg-gradient-to-r from-[#FFFFFF] via-[#FFFFFF] to-[#FFFFFF] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#0A0A0A]">Owner brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#0A0A0A]">
          {sellerAddresses.length} seller pickup {sellerAddresses.length === 1 ? "address" : "addresses"} saved · {ready} ready for booking · {needsSetup} need Shiprocket setup · {storeHidden} store {storeHidden === 1 ? "address" : "addresses"} kept hidden.
        </p>
      </section>

      <section className="mb-8 mt-8">
        <div className="mb-3 flex items-end justify-between">
          <h2 className="font-display text-2xl">Pickup health</h2>
          <span className="text-[10px] uppercase tracking-widest text-[#8A8A8A]">Seller addresses · live</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Seller addresses", sellerAddresses.length, "Saved at seller approval"],
            ["Active", activeSeller.length, "Used as collection origin"],
            ["Ready for booking", ready, "Linked to a Shiprocket location"],
            ["Needs setup", needsSetup, needsSetup ? "Create in Shiprocket below" : "Nothing pending"],
          ].map(([label, value, hint]) => (
            <div key={String(label)} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-4">
              <p className="text-[10px] uppercase tracking-[0.16em] text-[#5C5C5C]">{label}</p>
              <p className={`mt-2 font-display text-2xl ${label === "Needs setup" && needsSetup ? "text-[#0A0A0A]" : "text-[#0A0A0A]"}`}>{value}</p>
              <p className="mt-2 text-[11px] text-[#8A8A8A]">{hint}</p>
            </div>
          ))}
        </div>
      </section>

      <ShiprocketPickupSync />

      <PickupAddressManager />

      <p className="mt-12 border-t border-[#0A0A0A]/20 pt-5 text-xs text-[#8A8A8A]">
        JEEVA private administration · Only the store owner can manage pickup addresses.
      </p>
    </main>
  );
}
