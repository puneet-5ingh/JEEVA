"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdminLive } from "@/lib/admin-live";

type Address = {
  id: string;
  label: string;
  contactName: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
  isActive: boolean;
};

type Seller = {
  id: string;
  name: string;
  businessName: string | null;
  email: string | null;
  phone: string | null;
  gstin: string | null;
  commissionType: "PERCENTAGE" | "FIXED";
  commissionValue: string | number | null;
  settlementMode: "FULL_ACTUAL_COST" | "DEDUCT_SHIPPING_AND_COMMISSION" | null;
  status: string;
  notes: string | null;
  pickupAddresses: Address[];
};

const inputClass = "w-full rounded-xl border border-black/15 bg-[#FFFFFF] px-3 py-2.5 text-sm text-[#0A0A0A] outline-none focus:border-[#0A0A0A]";
const labelClass = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-[#5C5C5C]";
const buttonClass = "rounded-xl bg-[#0A0A0A] px-4 py-2.5 text-sm font-semibold text-[#FFFFFF] hover:bg-[#0A0A0A] disabled:opacity-50";

const emptySeller = {
  name: "",
  businessName: "",
  email: "",
  phone: "",
  gstin: "",
  commissionType: "PERCENTAGE" as "PERCENTAGE" | "FIXED",
  commissionValue: "0",
  settlementMode: "" as "" | "FULL_ACTUAL_COST" | "DEDUCT_SHIPPING_AND_COMMISSION",
  notes: "",
};

const emptyAddress = {
  label: "",
  contactName: "",
  phone: "",
  email: "",
  line1: "",
  line2: "",
  landmark: "",
  city: "",
  state: "",
  pincode: "",
  gstin: "",
  isDefault: false,
};

export default function AdminSellersPage() {
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [form, setForm] = useState(emptySeller);
  const [addressForm, setAddressForm] = useState(emptyAddress);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addressSellerId, setAddressSellerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const loadSellers = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/sellers", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Could not load sellers.");
      setSellers(data.sellers);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load sellers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useAdminLive(loadSellers);
  useEffect(() => { void loadSellers(); }, [loadSellers]);

  async function saveSeller(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(editingId ? `/api/admin/sellers/${editingId}` : "/api/admin/sellers", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, commissionValue: Number(form.commissionValue), settlementMode: form.settlementMode || null }),
      });
      // Read as text first: an empty or non-JSON response (session expired, proxy, redirect) must not crash with a JSON parse error.
      const raw = await response.text();
      let data: { success?: boolean; error?: string } = {};
      try { data = raw ? JSON.parse(raw) : {}; } catch { data = {}; }
      if (!response.ok || !data.success) {
        throw new Error(data.error || (raw ? "Seller could not be saved." : `Server gave no response (HTTP ${response.status}). Refresh the page, check you are still signed in as owner, and try again.`));
      }
      setForm(emptySeller);
      setEditingId(null);
      setMessage(editingId ? "Seller details updated." : "Seller created successfully.");
      await loadSellers();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Seller could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  function editSeller(seller: Seller) {
    setEditingId(seller.id);
    setForm({
      name: seller.name,
      businessName: seller.businessName || "",
      email: seller.email || "",
      phone: seller.phone || "",
      gstin: seller.gstin || "",
      commissionType: seller.commissionType,
      commissionValue: String(seller.commissionValue ?? 0),
      settlementMode: seller.settlementMode || "",
      notes: seller.notes || "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function toggleSeller(seller: Seller) {
    const nextStatus = seller.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    if (!window.confirm(`${nextStatus === "ACTIVE" ? "Activate" : "Deactivate"} ${seller.name}?`)) return;
    try {
      const response = await fetch(`/api/admin/sellers/${seller.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Status update failed.");
      setMessage(`Seller ${nextStatus.toLowerCase()}.`);
      await loadSellers();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Status update failed.");
    }
  }

  async function saveAddress(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!addressSellerId) return;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`/api/admin/sellers/${addressSellerId}/pickup-addresses`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(addressForm),
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || "Address could not be saved.");
      setAddressForm(emptyAddress);
      setAddressSellerId(null);
      setMessage("Pickup address added successfully.");
      await loadSellers();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Address could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-[1600px] space-y-8 bg-transparent px-4 py-7 text-[#0A0A0A] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-800">JEEVA / ADMIN</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">Seller profiles, commission & pickup</h1>
            <p className="mt-2 text-sm text-[#5C5C5C]">Manage seller profiles, commissions and private pickup locations.</p>
          </div>
          <div className="rounded-2xl border border-black/10 bg-[#FFFFFF] px-5 py-3">
            <p className="text-xs text-[#5C5C5C]">Total sellers</p>
            <p className="text-2xl font-semibold">{sellers.length}</p>
          </div>
        </header>

        {message && <div className="rounded-xl border border-black/10 bg-[#FFFFFF] px-4 py-3 text-sm">{message}</div>}

        <section className="rounded-2xl border border-black/10 bg-[#FFFFFF] p-5 shadow-sm md:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">{editingId ? "Edit seller" : "Add new seller"}</h2>
            {editingId && <button type="button" className="text-sm underline" onClick={() => { setEditingId(null); setForm(emptySeller); }}>Cancel edit</button>}
          </div>
          <form onSubmit={saveSeller} className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div><label className={labelClass}>Seller / contact name *</label><input className={inputClass} required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div><label className={labelClass}>Business name</label><input className={inputClass} value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} /></div>
            <div><label className={labelClass}>Email</label><input type="email" className={inputClass} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div><label className={labelClass}>Phone</label><input className={inputClass} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div><label className={labelClass}>GSTIN</label><input className={inputClass} value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} /></div>
            <div><label className={labelClass}>Commission type</label><select className={inputClass} value={form.commissionType} onChange={(e) => setForm({ ...form, commissionType: e.target.value as "PERCENTAGE" | "FIXED" })}><option value="PERCENTAGE">Percentage (%)</option><option value="FIXED">Fixed amount (₹ per unit)</option></select></div>
            <div><label className={labelClass}>Commission value *</label><input type="number" min="0" step="0.01" className={inputClass} required value={form.commissionValue} onChange={(e) => setForm({ ...form, commissionValue: e.target.value })} /></div>
            <div className="md:col-span-2"><label className={labelClass}>Supplier settlement policy *</label><select className={inputClass} required value={form.settlementMode} onChange={(e) => setForm({ ...form, settlementMode: e.target.value as typeof form.settlementMode })}><option value="">Choose settlement policy</option><option value="FULL_ACTUAL_COST">Pay full actual product cost (no shipping/commission deduction)</option><option value="DEDUCT_SHIPPING_AND_COMMISSION">Deduct shipping and JEEVA commission from actual cost</option></select><p className="mt-1 text-xs text-[#5C5C5C]">Applies to this supplier only. Existing order settlements must retain their recorded terms.</p></div>
            <div className="md:col-span-2"><label className={labelClass}>Internal notes</label><input className={inputClass} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            <div className="flex items-end"><button className={buttonClass} disabled={saving}>{saving ? "Saving..." : editingId ? "Update seller" : "Create seller"}</button></div>
          </form>
        </section>

        {addressSellerId && (
          <section className="rounded-2xl border border-amber-400/30 bg-[#FFFFFF] p-5 shadow-sm md:p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Add seller pickup address</h2>
              <button type="button" className="text-sm underline" onClick={() => setAddressSellerId(null)}>Close</button>
            </div>
            <form onSubmit={saveAddress} className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {([
                ["label", "Address label *"], ["contactName", "Pickup contact name *"], ["phone", "Pickup phone *"],
                ["email", "Pickup email"], ["line1", "Address line 1 *"], ["line2", "Address line 2"],
                ["landmark", "Landmark"], ["city", "City *"], ["state", "State *"],
                ["pincode", "6-digit PIN code *"], ["gstin", "GSTIN"],
              ] as const).map(([key, title]) => (
                <div key={key}>
                  <label className={labelClass}>{title}</label>
                  <input className={inputClass} required={title.endsWith("*")} type={key === "email" ? "email" : "text"} maxLength={key === "pincode" ? 6 : undefined} value={addressForm[key]} onChange={(e) => setAddressForm({ ...addressForm, [key]: key === "pincode" ? e.target.value.replace(/\D/g, "").slice(0, 6) : e.target.value })} />
                </div>
              ))}
              <label className="flex items-center gap-2 self-end pb-3 text-sm"><input type="checkbox" checked={addressForm.isDefault} onChange={(e) => setAddressForm({ ...addressForm, isDefault: e.target.checked })} /> Make default pickup address</label>
              <div className="flex items-end"><button className={buttonClass} disabled={saving}>{saving ? "Saving..." : "Save pickup address"}</button></div>
            </form>
            <p className="mt-4 text-xs text-[#5C5C5C]">Pickup contact and address are private operational details. They are not shown to customers.</p>
          </section>
        )}

        <section className="space-y-4">
          <h2 className="text-lg font-semibold">Registered sellers</h2>
          {loading ? <div className="rounded-2xl bg-[#FFFFFF] p-8 text-sm text-[#5C5C5C]">Loading sellers...</div> : sellers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/15 bg-[#FFFFFF] p-10 text-center text-sm text-[#5C5C5C]">No sellers added yet. Create your first seller above.</div>
          ) : sellers.map((seller) => (
            <article key={seller.id} className="rounded-2xl border border-black/10 bg-[#FFFFFF] p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold">{seller.name}</h3>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${seller.status === "ACTIVE" ? "bg-emerald-400/10 text-emerald-800" : "bg-black/10 text-[#5C5C5C]"}`}>{seller.status}</span>
                  </div>
                  <p className="mt-1 text-sm text-[#5C5C5C]">{seller.businessName || "Business name not set"}</p>
                  <p className="mt-2 text-sm text-[#5C5C5C]">{seller.phone || "No phone"} {seller.email ? ` · ${seller.email}` : ""}</p>
                  <p className="mt-2 text-sm font-medium">Commission: {seller.commissionValue === null || seller.commissionValue === undefined || seller.commissionValue === "" ? "Not set" : seller.commissionType === "PERCENTAGE" ? `${seller.commissionValue}%` : `₹${seller.commissionValue} per unit`}</p>
                  <p className="mt-1 text-sm text-[#5C5C5C]">Settlement: {seller.settlementMode === "FULL_ACTUAL_COST" ? "Full actual product cost" : seller.settlementMode === "DEDUCT_SHIPPING_AND_COMMISSION" ? "Shipping + commission deducted" : "Not configured — choose before settlement"}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="rounded-xl border border-black/15 px-3 py-2 text-sm" onClick={() => editSeller(seller)}>Edit</button>
                  <button type="button" className="rounded-xl border border-black/15 px-3 py-2 text-sm" onClick={() => { setAddressSellerId(seller.id); setAddressForm(emptyAddress); }}>{seller.status === "ACTIVE" ? "Add pickup address" : "Activate to add address"}</button>
                  <button type="button" className="rounded-xl border border-black/15 px-3 py-2 text-sm" onClick={() => toggleSeller(seller)}>{seller.status === "ACTIVE" ? "Deactivate" : "Activate"}</button>
                </div>
              </div>
              <div className="mt-5 border-t border-black/10 pt-4">
                <div className="mb-3 flex items-center justify-between"><h4 className="text-sm font-semibold">Pickup addresses</h4><span className="text-xs text-[#5C5C5C]">{seller.pickupAddresses.length} saved</span></div>
                {seller.pickupAddresses.length === 0 ? <p className="text-sm text-[#8A8A8A]">No pickup address saved.</p> : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {seller.pickupAddresses.map((address) => (
                      <div key={address.id} className="rounded-xl bg-black/5 p-3 text-sm">
                        <div className="flex flex-wrap items-center gap-2 font-semibold">{address.label}{address.isDefault && <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-800">DEFAULT</span>}</div>
                        <p className="mt-1 text-[#5C5C5C]">{address.contactName} · {address.phone}</p>
                        <p className="mt-1 text-[#5C5C5C]">{address.line1}{address.line2 ? `, ${address.line2}` : ""}{address.landmark ? `, ${address.landmark}` : ""}</p>
                        <p className="text-[#5C5C5C]">{address.city}, {address.state} - {address.pincode}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
