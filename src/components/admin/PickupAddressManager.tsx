"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";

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
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type AddressForm = {
  label: string;
  contactName: string;
  phone: string;
  email: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  gstin: string;
  shiprocketPickupLocation: string;
  isDefault: boolean;
};

const emptyForm: AddressForm = {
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
  shiprocketPickupLocation: "",
  isDefault: false,
};

const inputClass =
  "w-full border border-[#B99A68]/25 bg-[#090909] px-4 py-3 text-sm text-white outline-none transition placeholder:text-[#686158] focus:border-[#B99A68]";

const labelClass =
  "mb-2 block text-[10px] uppercase tracking-[0.16em] text-[#D8CCB9]";

export default function PickupAddressManager() {
  const [addresses, setAddresses] = useState<PickupAddress[]>([]);
  const [form, setForm] = useState<AddressForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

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

      setAddresses(result.addresses as PickupAddress[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load addresses.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  function updateField<K extends keyof AddressForm>(
    key: K,
    value: AddressForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function startEdit(address: PickupAddress) {
    setEditingId(address.id);
    setForm({
      label: address.label,
      contactName: address.contactName,
      phone: address.phone,
      email: address.email ?? "",
      line1: address.line1,
      line2: address.line2 ?? "",
      landmark: address.landmark ?? "",
      city: address.city,
      state: address.state,
      pincode: address.pincode,
      gstin: address.gstin ?? "",
      shiprocketPickupLocation: address.shiprocketPickupLocation ?? "",
      isDefault: address.isDefault,
    });
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetForm() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setMessage("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");

    try {
      const url = editingId
        ? `/api/admin/pickup-addresses/${encodeURIComponent(editingId)}`
        : "/api/admin/pickup-addresses";

      const response = await fetch(url, {
        method: editingId ? "PATCH" : "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          email: form.email.trim(),
          line2: form.line2.trim(),
          landmark: form.landmark.trim(),
          gstin: form.gstin.trim().toUpperCase(),
          shiprocketPickupLocation: form.shiprocketPickupLocation.trim(),
          ...(editingId ? {} : { isActive: true }),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to save pickup address.");
      }

      setMessage(editingId ? "Pickup address updated." : "Pickup address added.");
      setEditingId(null);
      setForm(emptyForm);
      await loadAddresses();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save address.");
    } finally {
      setSaving(false);
    }
  }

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

  return (
    <div className="space-y-10">
      <section className="border border-[#B99A68]/25 bg-[#111111] p-6 sm:p-8">
        <div className="mb-7">
          <p className="mb-2 text-[10px] uppercase tracking-[0.24em] text-[#B99A68]">
            {editingId ? "Update saved details" : "New shipping origin"}
          </p>
          <h2 className="font-display text-3xl">
            {editingId ? "Edit pickup address" : "Add pickup address"}
          </h2>
          <p className="mt-2 text-sm text-[#A7A198]">
            Enter the address where the courier should collect JEEVA parcels.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="pickup-label">Address label</label>
              <input
                id="pickup-label"
                className={inputClass}
                value={form.label}
                onChange={(e) => updateField("label", e.target.value)}
                placeholder="e.g. Main warehouse"
                required
                minLength={2}
                maxLength={80}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="pickup-contact">Contact person</label>
              <input
                id="pickup-contact"
                className={inputClass}
                value={form.contactName}
                onChange={(e) => updateField("contactName", e.target.value)}
                placeholder="Full name"
                required
                maxLength={120}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="pickup-phone">Mobile number</label>
              <input
                id="pickup-phone"
                className={inputClass}
                type="tel"
                inputMode="tel"
                value={form.phone}
                onChange={(e) => updateField("phone", e.target.value)}
                placeholder="10-digit Indian mobile number"
                required
                maxLength={16}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="pickup-email">Email (optional)</label>
              <input
                id="pickup-email"
                className={inputClass}
                type="email"
                value={form.email}
                onChange={(e) => updateField("email", e.target.value)}
                placeholder="Contact email"
                maxLength={254}
              />
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="pickup-line1">Address line 1</label>
            <input
              id="pickup-line1"
              className={inputClass}
              value={form.line1}
              onChange={(e) => updateField("line1", e.target.value)}
              placeholder="Building, street, area"
              required
              maxLength={200}
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="pickup-line2">Address line 2 (optional)</label>
              <input
                id="pickup-line2"
                className={inputClass}
                value={form.line2}
                onChange={(e) => updateField("line2", e.target.value)}
                placeholder="Apartment, floor, etc."
                maxLength={200}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="pickup-landmark">Landmark (optional)</label>
              <input
                id="pickup-landmark"
                className={inputClass}
                value={form.landmark}
                onChange={(e) => updateField("landmark", e.target.value)}
                placeholder="Nearby landmark"
                maxLength={120}
              />
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <div>
              <label className={labelClass} htmlFor="pickup-city">City</label>
              <input
                id="pickup-city"
                className={inputClass}
                value={form.city}
                onChange={(e) => updateField("city", e.target.value)}
                required
                maxLength={100}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="pickup-state">State</label>
              <input
                id="pickup-state"
                className={inputClass}
                value={form.state}
                onChange={(e) => updateField("state", e.target.value)}
                required
                maxLength={100}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="pickup-pincode">PIN code</label>
              <input
                id="pickup-pincode"
                className={inputClass}
                inputMode="numeric"
                value={form.pincode}
                onChange={(e) => updateField("pincode", e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="6 digits"
                required
                minLength={6}
                maxLength={6}
              />
            </div>
          </div>

          <div>
            <label className={labelClass} htmlFor="pickup-gstin">GSTIN (optional)</label>
            <input
              id="pickup-gstin"
              className={inputClass}
              value={form.gstin}
              onChange={(e) => updateField("gstin", e.target.value.toUpperCase())}
              placeholder="15-character GSTIN"
              maxLength={15}
            />
          </div>

          <div>
            <label className={labelClass} htmlFor="pickup-shiprocket">Shiprocket pickup location name (for automated booking)</label>
            <input
              id="pickup-shiprocket"
              className={inputClass}
              value={form.shiprocketPickupLocation}
              onChange={(e) => updateField("shiprocketPickupLocation", e.target.value)}
              placeholder="Exact nickname from Shiprocket → Settings → Pickup Addresses"
              maxLength={80}
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 text-sm text-[#D8CCB9]">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => updateField("isDefault", e.target.checked)}
              className="mt-1 accent-[#C7A46B]"
            />
            <span>
              Set as default pickup address
              <span className="mt-1 block text-xs text-[#827B70]">
                The default address will be preselected for future shipment preparation.
              </span>
            </span>
          </label>

          {error && (
            <p role="alert" className="border border-red-900/70 bg-red-950/30 px-4 py-3 text-sm text-red-300">
              {error}
            </p>
          )}
          {message && (
            <p role="status" className="border border-[#B99A68]/30 bg-[#B99A68]/10 px-4 py-3 text-sm text-[#E4D1AE]">
              {message}
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={saving}
              className="bg-[#C7A46B] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#090909] transition hover:bg-[#D9BD8D] disabled:opacity-50"
            >
              {saving ? "Saving..." : editingId ? "Save changes" : "Add pickup address"}
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="border border-[#B99A68]/25 px-6 py-3 text-xs uppercase tracking-[0.16em] text-[#D8CCB9] hover:border-[#B99A68]"
              >
                Cancel edit
              </button>
            )}
          </div>
        </form>
      </section>

      <section>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 text-[10px] uppercase tracking-[0.24em] text-[#B99A68]">
              Saved shipping origins
            </p>
            <h2 className="font-display text-3xl">Pickup address book</h2>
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
          <p className="border border-[#B99A68]/20 bg-[#111111] p-8 text-sm text-[#A7A198]">
            Loading saved addresses...
          </p>
        ) : addresses.length === 0 ? (
          <div className="border border-dashed border-[#B99A68]/30 bg-[#111111] p-10 text-center">
            <p className="font-display text-2xl">No pickup addresses yet</p>
            <p className="mt-2 text-sm text-[#A7A198]">
              Add your first verified shipping origin using the form above.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {addresses.map((address) => (
              <article
                key={address.id}
                className={`border bg-[#111111] p-6 ${
                  address.isDefault
                    ? "border-[#C7A46B]/70"
                    : "border-[#B99A68]/20"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-2xl text-[#F5F0E7]">
                      {address.label}
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {address.isDefault && (
                        <span className="border border-[#C7A46B]/50 px-2 py-1 text-[9px] uppercase tracking-[0.14em] text-[#D9BD8D]">
                          Default
                        </span>
                      )}
                      <span className={`border px-2 py-1 text-[9px] uppercase tracking-[0.14em] ${
                        address.isActive
                          ? "border-emerald-900/70 text-emerald-300"
                          : "border-red-900/70 text-red-300"
                      }`}>
                        {address.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => startEdit(address)}
                    className="text-xs uppercase tracking-[0.12em] text-[#D9BD8D] underline underline-offset-4 hover:text-white"
                  >
                    Edit
                  </button>
                </div>

                <div className="mt-5 space-y-1 text-sm text-[#C5BFB5]">
                  <p>{address.contactName} · {address.phone}</p>
                  {address.email && <p>{address.email}</p>}
                  <p>{address.line1}</p>
                  {address.line2 && <p>{address.line2}</p>}
                  {address.landmark && <p>Landmark: {address.landmark}</p>}
                  <p>{address.city}, {address.state} — {address.pincode}</p>
                  {address.gstin && <p className="pt-1 text-xs text-[#A7A198]">GSTIN: {address.gstin}</p>}
                  <p className="pt-1 text-xs text-[#A7A198]">Shiprocket location: {address.shiprocketPickupLocation || "not linked (automated booking disabled)"}</p>
                </div>

                <div className="mt-6 flex flex-wrap gap-3 border-t border-[#B99A68]/15 pt-4">
                  {address.isActive && !address.isDefault && (
                    <button
                      type="button"
                      disabled={busyId === address.id}
                      onClick={() => void updateAddress(address.id, { isDefault: true })}
                      className="text-xs text-[#D9BD8D] underline underline-offset-4 disabled:opacity-50"
                    >
                      Set as default
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === address.id}
                    onClick={() => void updateAddress(address.id, { isActive: !address.isActive })}
                    className="text-xs text-[#A7A198] underline underline-offset-4 disabled:opacity-50"
                  >
                    {busyId === address.id
                      ? "Updating..."
                      : address.isActive
                        ? "Deactivate"
                        : "Activate"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
