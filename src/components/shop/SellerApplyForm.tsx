"use client";

import { useMemo, useState, type FormEvent } from "react";
import { KYC_DOCUMENT_LABELS } from "@/lib/seller-kyc-constants";

type Defaults = { email: string; contactName: string; phone: string };

const PATTERNS = {
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
  gstin: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
  ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/,
  phone: /^[6-9][0-9]{9}$/,
  pincode: /^[0-9]{6}$/,
  account: /^[0-9]{6,18}$/,
};

const field =
  "mt-1.5 w-full border border-[#B99A68]/40 bg-white px-3 py-2.5 text-sm text-[#1a1a1a] outline-none focus:border-[#B99A68]";
const label = "block text-[11px] uppercase tracking-[0.14em] text-neutral-600";
const MAX_MB = 5;

export default function SellerApplyForm({ defaults }: { defaults: Defaults }) {
  const [values, setValues] = useState({
    businessName: "",
    contactName: defaults.contactName,
    phone: defaults.phone,
    email: defaults.email,
    gstin: "",
    pan: "",
    addressLine1: "",
    city: "",
    state: "",
    pincode: "",
    bankAccountHolder: "",
    bankAccountNumber: "",
    bankAccountNumberConfirm: "",
    bankIfsc: "",
    consent: false,
  });
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<string | null>(null);

  const set = (key: keyof typeof values, value: string | boolean) => setValues((prev) => ({ ...prev, [key]: value }));

  const checks = useMemo(() => {
    const gstinOk = values.gstin.trim() === "" || PATTERNS.gstin.test(values.gstin.trim().toUpperCase());
    return {
      pan: PATTERNS.pan.test(values.pan.trim().toUpperCase()),
      gstin: gstinOk,
      ifsc: PATTERNS.ifsc.test(values.bankIfsc.trim().toUpperCase()),
      phone: PATTERNS.phone.test(values.phone.trim()),
      pincode: PATTERNS.pincode.test(values.pincode.trim()),
      account: PATTERNS.account.test(values.bankAccountNumber.replace(/\s+/g, "")),
      accountMatch: values.bankAccountNumber.replace(/\s+/g, "") === values.bankAccountNumberConfirm.replace(/\s+/g, "") && values.bankAccountNumberConfirm !== "",
    };
  }, [values]);

  const requiredDocs = ["panCard", "addressProof", "cancelledCheque"] as const;
  const docsNeeded = values.gstin.trim() ? [...requiredDocs, "gstCertificate" as const] : [...requiredDocs];
  const docsMissing = docsNeeded.filter((key) => !files[key]);

  function pickFile(key: string, file: File | null) {
    if (file && file.size > MAX_MB * 1024 * 1024) {
      setError(`${KYC_DOCUMENT_LABELS[key as keyof typeof KYC_DOCUMENT_LABELS]} must be ${MAX_MB} MB or smaller.`);
      return;
    }
    setError("");
    setFiles((prev) => ({ ...prev, [key]: file }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!checks.pan) return setError("PAN format looks wrong (example ABCDE1234F).");
    if (!checks.gstin) return setError("GSTIN format looks wrong.");
    if (!checks.ifsc) return setError("IFSC format looks wrong (example SBIN0001234).");
    if (!checks.phone) return setError("Enter a valid 10-digit mobile number.");
    if (!checks.pincode) return setError("Pincode must be 6 digits.");
    if (!checks.account) return setError("Account number must be 6 to 18 digits.");
    if (!checks.accountMatch) return setError("Account numbers do not match.");
    if (docsMissing.length) return setError(`Upload: ${docsMissing.map((key) => KYC_DOCUMENT_LABELS[key]).join(", ")}.`);
    if (!values.consent) return setError("Please accept the seller terms and data consent.");

    const body = new FormData();
    for (const [key, value] of Object.entries(values)) body.append(key, String(value));
    for (const [key, file] of Object.entries(files)) if (file) body.append(key, file);

    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/seller/apply", { method: "POST", body });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not submit your application.");
      setDone("Application submitted. We review every application and will email you within 2 working days.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit your application.");
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <div className="border border-emerald-600/40 bg-white p-8 text-[#1a1a1a]">
        <p className="font-display text-2xl">Thank you</p>
        <p className="mt-3 text-sm leading-6 text-neutral-700">{done}</p>
      </div>
    );
  }

  const ok = (value: boolean) => (value ? "text-emerald-700" : "text-neutral-400");

  return (
    <form onSubmit={submit} className="space-y-8 border border-[#B99A68]/30 bg-white p-6 text-[#1a1a1a] sm:p-8" noValidate>
      {error && <p role="alert" className="border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}</p>}

      <section className="grid gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 font-display text-xl">Business details</h2>
        <label className={label}>Business name *<input required className={field} value={values.businessName} onChange={(e) => set("businessName", e.target.value)} /></label>
        <label className={label}>Contact person *<input required className={field} value={values.contactName} onChange={(e) => set("contactName", e.target.value)} /></label>
        <label className={label}>Mobile *<input required inputMode="numeric" className={field} value={values.phone} onChange={(e) => set("phone", e.target.value)} /><span className={`text-[11px] ${ok(checks.phone)}`}>10 digits</span></label>
        <label className={label}>Business email *<input required type="email" className={field} value={values.email} onChange={(e) => set("email", e.target.value)} /></label>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 font-display text-xl">Tax details</h2>
        <label className={label}>PAN *<input required className={`${field} uppercase`} value={values.pan} onChange={(e) => set("pan", e.target.value)} placeholder="ABCDE1234F" /><span className={`text-[11px] ${ok(checks.pan)}`}>{checks.pan ? "Looks valid" : "Format ABCDE1234F"}</span></label>
        <label className={label}>GSTIN (if registered)<input className={`${field} uppercase`} value={values.gstin} onChange={(e) => set("gstin", e.target.value)} placeholder="22AAAAA0000A1Z5" /><span className={`text-[11px] ${ok(checks.gstin && values.gstin !== "")}`}>{values.gstin && !checks.gstin ? "Format looks wrong" : "Leave blank if not registered"}</span></label>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 font-display text-xl">Pickup address</h2>
        <p className="sm:col-span-2 text-xs text-neutral-600">Our courier partner collects orders from this address. Keep it accurate so pickups do not fail.</p>
        <label className={`${label} sm:col-span-2`}>Address line *<input required className={field} value={values.addressLine1} onChange={(e) => set("addressLine1", e.target.value)} /></label>
        <label className={label}>City *<input required className={field} value={values.city} onChange={(e) => set("city", e.target.value)} /></label>
        <label className={label}>State *<input required className={field} value={values.state} onChange={(e) => set("state", e.target.value)} /></label>
        <label className={label}>Pincode *<input required inputMode="numeric" className={field} value={values.pincode} onChange={(e) => set("pincode", e.target.value)} /><span className={`text-[11px] ${ok(checks.pincode)}`}>6 digits</span></label>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <h2 className="sm:col-span-2 font-display text-xl">Payout bank account</h2>
        <p className="sm:col-span-2 text-xs text-neutral-600">Stored encrypted. Our team sees only the last four digits in day-to-day screens.</p>
        <label className={label}>Account holder name *<input required className={field} value={values.bankAccountHolder} onChange={(e) => set("bankAccountHolder", e.target.value)} /></label>
        <label className={label}>IFSC *<input required className={`${field} uppercase`} value={values.bankIfsc} onChange={(e) => set("bankIfsc", e.target.value)} placeholder="SBIN0001234" /><span className={`text-[11px] ${ok(checks.ifsc)}`}>{checks.ifsc ? "Looks valid" : "Format SBIN0001234"}</span></label>
        <label className={label}>Account number *<input required inputMode="numeric" autoComplete="off" className={field} value={values.bankAccountNumber} onChange={(e) => set("bankAccountNumber", e.target.value)} /></label>
        <label className={label}>Re-enter account number *<input required inputMode="numeric" autoComplete="off" className={field} value={values.bankAccountNumberConfirm} onChange={(e) => set("bankAccountNumberConfirm", e.target.value)} /><span className={`text-[11px] ${ok(checks.accountMatch)}`}>{values.bankAccountNumberConfirm && !checks.accountMatch ? "Does not match" : "Must match"}</span></label>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-xl">Documents</h2>
        <p className="text-xs text-neutral-600">PDF, JPG or PNG, up to {MAX_MB} MB each. Documents are stored privately and never shown publicly.</p>
        {(Object.keys(KYC_DOCUMENT_LABELS) as (keyof typeof KYC_DOCUMENT_LABELS)[]).map((key) => {
          const required = docsNeeded.includes(key);
          return (
            <label key={key} className={label}>
              {KYC_DOCUMENT_LABELS[key]} {required ? "*" : "(optional)"}
              <input type="file" accept="application/pdf,image/jpeg,image/png" className="mt-1.5 block w-full text-sm" onChange={(e) => pickFile(key, e.target.files?.[0] ?? null)} />
              {files[key] && <span className="text-[11px] text-emerald-700">Selected: {files[key]?.name}</span>}
            </label>
          );
        })}
      </section>

      <section className="space-y-4 border-t border-[#B99A68]/30 pt-6">
        <label className="flex items-start gap-3 text-sm text-neutral-700">
          <input type="checkbox" className="mt-1 accent-[#B99A68]" checked={values.consent} onChange={(e) => set("consent", e.target.checked)} />
          <span>I confirm these details are accurate, I accept the seller terms, and I consent to JEEVA verifying my documents and using my bank details only for payouts.</span>
        </label>
        <button type="submit" disabled={submitting} className="w-full bg-[#B99A68] px-6 py-4 text-xs font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-[#8a6d3b] disabled:opacity-50">
          {submitting ? "Submitting…" : "Submit application"}
        </button>
      </section>
    </form>
  );
}
