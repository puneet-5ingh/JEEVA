"use client";
import ExportButtons from "@/components/admin/ExportButtons";

import { useCallback, useEffect, useState } from "react";
import { useAdminLive } from "@/lib/admin-live";

type PickupAddress = {
  id: string;
  label: string;
  contactName: string;
  phone: string;
  email: string | null;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  country: string;
  gstin: string | null;
  shiprocketPickupLocation: string | null;
  sellerId: string | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export default function PickupAddressManager() {
  const [addresses, setAddresses] = useState<PickupAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE" | "NOT_LINKED">("ALL");

  const loadAddresses = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/pickup-addresses", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load pickup addresses.");
      }

      // Only seller-account pickup addresses are listed here. Store addresses stay in the database, hidden from this page.
      setAddresses((result.addresses as PickupAddress[]).filter((address) => Boolean(address.sellerId)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load addresses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useAdminLive(loadAddresses);
  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  async function updateAddress(
    id: string,
    changes: { isActive?: boolean; isDefault?: boolean },
  ) {
    setBusyId(id);
    setError("");
    setMessage("");

    try {
      const response = await fetch(
        `/api/admin/pickup-addresses/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(changes),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to update address.");
      }

      setMessage(
        changes.isDefault
          ? "Default pickup address updated."
          : changes.isActive === false
            ? "Pickup address deactivated."
            : "Pickup address activated.",
      );

      await loadAddresses();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update address.");
    } finally {
      setBusyId(null);
    }
  }

  const needle = query.trim().toLowerCase();
  const visibleAddresses = addresses.filter((address) => {
    if (statusFilter === "ACTIVE" && !address.isActive) return false;
    if (statusFilter === "INACTIVE" && address.isActive) return false;
    if (statusFilter === "NOT_LINKED" && address.shiprocketPickupLocation) return false;
    if (!needle) return true;
    return [address.label, address.contactName, address.phone, address.email, address.line1, address.city, address.state, address.pincode, address.gstin, address.shiprocketPickupLocation]
      .some((value) => (value ?? "").toLowerCase().includes(needle));
  });

  function fullAddress(address: PickupAddress) {
    return [address.line1, address.line2, address.landmark, address.city, address.state, address.pincode, "India"].filter(Boolean).join(", ");
  }

  const exportRows: (string | number)[][] = [
    ["Sr. No.", "Seller / label", "Contact name", "Phone", "Email", "Address", "City", "State", "Pincode", "GSTIN", "Shiprocket location", "Status", "Default"],
    ...visibleAddresses.map((address, index) => [
      index + 1, address.label, address.contactName, address.phone, address.email ?? "", fullAddress(address),
      address.city, address.state, address.pincode, address.gstin ?? "", address.shiprocketPickupLocation ?? "",
      address.isActive ? "Active" : "Inactive", address.isDefault ? "Yes" : "No",
    ]),
  ];

  const chip = (active: boolean) =>
    `border px-3 py-2 text-[10px] uppercase tracking-[0.16em] transition ${active ? "border-[#E7C990] text-[#E7C990]" : "border-[#B99A68]/25 text-[#A7A198] hover:border-[#B99A68]/60"}`;

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-1 text-[9px] uppercase tracking-[0.2em] text-[#B99A68]">
              Saved shipping origins
            </p>
            <h2 className="font-display text-2xl">Pickup address book</h2>
            <p className="mt-1 text-[11px] text-[#777168]">Seller pickup addresses, saved when the seller account was created. Store addresses are not shown here.</p>
          </div>
          <button
            type="button"
            onClick={() => void loadAddresses()}
            disabled={loading}
            className="border border-[#B99A68]/25 px-4 py-2 text-xs uppercase tracking-[0.12em] text-[#D8CCB9] hover:border-[#B99A68] disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <p className="border border-[#B99A68]/20 bg-[#111110] p-8 text-sm text-[#A7A198]">
            Loading saved addresses...
          </p>
        ) : addresses.length === 0 ? (
          <div className="border border-dashed border-[#B99A68]/30 bg-[#111110] p-10 text-center">
            <p className="font-display text-2xl">No pickup addresses yet</p>
            <p className="mt-2 text-sm text-[#A7A198]">
              Add your first verified shipping origin using the form above.
            </p>
          </div>
        ) : (
          <>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-2">
              <label className="min-w-[260px] text-[10px] uppercase tracking-[0.16em] text-[#8F887E]">
                Search
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Name, phone, email, city, pincode, GSTIN"
                  className="mt-1 w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2 text-sm text-white outline-none focus:border-[#B99A68]"
                />
              </label>
              {([["ALL", "All"], ["ACTIVE", "Active"], ["INACTIVE", "Inactive"], ["NOT_LINKED", "Not linked"]] as const).map(([key, label]) => (
                <button key={key} type="button" className={chip(statusFilter === key)} onClick={() => setStatusFilter(key)}>{label}</button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[10px] uppercase tracking-[0.16em] text-[#777168]">Showing {visibleAddresses.length} of {addresses.length}</span>
              <ExportButtons filename={`pickup-addresses-${new Date().toISOString().slice(0, 10)}.csv`} rows={exportRows} />
            </div>
          </div>
          {visibleAddresses.length === 0 && (
            <p className="border border-[#B99A68]/20 bg-[#111110] p-6 text-center text-sm text-[#A7A198]">No address matches this search or filter.</p>
          )}
          {visibleAddresses.length > 0 && (
          <div className="overflow-x-auto border border-[#B99A68]/20 bg-[#111110]">
            <table className="w-full min-w-[1100px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#B99A68]/20 text-[9px] uppercase tracking-[0.16em] text-[#B99A68]">
                  <th className="px-4 py-3 font-normal">Sr. No.</th>
                  <th className="px-4 py-3 font-normal">Seller / label</th>
                  <th className="px-4 py-3 font-normal">Contact name</th>
                  <th className="px-4 py-3 font-normal">Phone</th>
                  <th className="px-4 py-3 font-normal">Email</th>
                  <th className="px-4 py-3 font-normal">Address</th>
                  <th className="px-4 py-3 font-normal">City</th>
                  <th className="px-4 py-3 font-normal">State</th>
                  <th className="px-4 py-3 font-normal">Pincode</th>
                  <th className="px-4 py-3 font-normal">GSTIN</th>
                  <th className="px-4 py-3 font-normal">Shiprocket location</th>
                  <th className="px-4 py-3 font-normal">Status</th>
                  <th className="px-4 py-3 text-right font-normal">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleAddresses.map((address, index) => (
                  <tr key={address.id} className="border-b border-[#B99A68]/10 align-top text-[#C5BFB5] last:border-b-0">
                    <td className="px-4 py-3 tabular-nums text-[#A7A198]">{index + 1}</td>
                    <td className="px-4 py-3">
                      <p className="font-display text-base text-[#F5F0E7]">{address.label}</p>
                      {address.isDefault && (
                        <span className="mt-1 inline-block border border-[#C7A46B]/50 px-2 py-0.5 text-[9px] uppercase tracking-[0.14em] text-[#D9BD8D]">Default</span>
                      )}
                    </td>
                    <td className="px-4 py-3">{address.contactName}</td>
                    <td className="px-4 py-3 tabular-nums">{address.phone}</td>
                    <td className="px-4 py-3">{address.email || "—"}</td>
                    <td className="px-4 py-3">{[address.line1, address.line2, address.landmark ? "Landmark: " + address.landmark : null].filter(Boolean).join(", ")}</td>
                    <td className="px-4 py-3">{address.city}</td>
                    <td className="px-4 py-3">{address.state}</td>
                    <td className="px-4 py-3 tabular-nums">{address.pincode}</td>
                    <td className="px-4 py-3">{address.gstin || "—"}</td>
                    <td className="px-4 py-3">{address.shiprocketPickupLocation || <span className="text-[#E7C990]">Not linked</span>}</td>
                    <td className="px-4 py-3">
                      <span className={`border px-2 py-1 text-[9px] uppercase tracking-[0.14em] ${address.isActive ? "border-emerald-900/70 text-emerald-300" : "border-red-900/70 text-red-300"}`}>
                        {address.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-col items-end gap-2 whitespace-nowrap">
                        <button type="button" onClick={() => void navigator.clipboard?.writeText(fullAddress(address))} className="text-xs text-[#D9BD8D] underline underline-offset-4">
                          Copy address
                        </button>
                        {address.isActive && !address.isDefault && (
                          <button type="button" disabled={busyId === address.id} onClick={() => void updateAddress(address.id, { isDefault: true })} className="text-xs text-[#D9BD8D] underline underline-offset-4 disabled:opacity-50">
                            Set as default
                          </button>
                        )}
                        <button type="button" disabled={busyId === address.id} onClick={() => void updateAddress(address.id, { isActive: !address.isActive })} className="text-xs text-[#A7A198] underline underline-offset-4 disabled:opacity-50">
                          {busyId === address.id ? "Updating..." : address.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
          </>
        )}
      </section>
    </div>
  );
}
