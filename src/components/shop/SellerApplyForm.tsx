"use client";

import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { KYC_DOCUMENT_LABELS } from "@/lib/seller-kyc-constants";

type Defaults = { email: string; contactName: string; phone: string };
type SavedDoc = { name: string };
type DocKey = keyof typeof KYC_DOCUMENT_LABELS;
type Existing = {
  values: {
    businessName: string; contactName: string; phone: string; email: string; gstin: string; pan: string;
    addressLine1: string; city: string; state: string; pincode: string; bankAccountHolder: string; bankIfsc: string;
  };
  savedDocs: Record<string, SavedDoc>;
  /** Documents the JEEVA team asked to upload again. */
  requestedDocs?: string[];
};
type Issue = { message: string; live: boolean };

const PATTERNS = {
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
  gstin: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
  ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/,
  phone: /^[6-9][0-9]{9}$/,
  pincode: /^[0-9]{6}$/,
  account: /^[0-9]{6,18}$/,
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_MB = 5;
const FIELD_ORDER = [
  "businessName", "contactName", "phone", "email", "pan", "gstin", "addressLine1", "city", "state", "pincode",
  "bankAccountHolder", "bankAccountNumber", "bankAccountNumberConfirm", "bankIfsc",
] as const;
type FieldKey = (typeof FIELD_ORDER)[number];

const shell = "mt-1.5 w-full border bg-white px-3 py-2.5 text-sm text-[#1a1a1a] outline-none transition focus:ring-2";

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function SectionHead({ n, title, note }: { n: string; title: string; note?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-3 border-b border-[#8F887E]/30 pb-2 sm:col-span-2">
      <span className="text-xs tracking-[0.2em] text-[#737067]">{n}</span>
      <h2 className="font-display text-xl">{title}</h2>
      {note && <p className="ml-auto text-[11px] text-neutral-500">{note}</p>}
    </div>
  );
}

function TextField({
  name, label, value, onChange, issue, attempted, hint, required, uppercase, inputMode, type, placeholder, className = "",
}: {
  name: FieldKey; label: string; value: string; onChange: (value: string) => void; issue?: Issue; attempted: boolean;
  hint?: string; required?: boolean; uppercase?: boolean; inputMode?: "numeric" | "text"; type?: string; placeholder?: string; className?: string;
}) {
  const error = issue && (attempted || issue.live) ? issue.message : null;
  const id = `seller-${name}`;
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-[11px] uppercase tracking-[0.14em] text-neutral-600">
        {label}
        {required ? " *" : ""}
      </label>
      <input
        id={id}
        name={name}
        type={type ?? "text"}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        inputMode={inputMode}
        autoComplete="off"
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-msg`}
        className={`${shell} ${uppercase ? "uppercase" : ""} ${error ? "border-alert/40 bg-alert-soft focus:ring-alert/40" : "border-neutral-300 focus:border-[#8F887E] focus:ring-[#8F887E]/25"}`}
      />
      <p id={`${id}-msg`} className={`mt-1 min-h-[1rem] text-[11px] ${error ? "font-medium text-alert" : "text-neutral-500"}`}>
        {error ?? hint ?? ""}
      </p>
    </div>
  );
}

function DocumentRow({
  docKey, label, required, file, saved, invalid, error, onPick, onRemoveSaved,
}: {
  docKey: DocKey; label: string; required: boolean; file: File | null; saved: SavedDoc | null; invalid: boolean;
  error?: string; onPick: (file: File | null) => void; onRemoveSaved: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [thumb, setThumb] = useState<string | null>(null);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) {
      setThumb(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setThumb(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function view() {
    if (!file) return;
    const url = URL.createObjectURL(file);
    window.open(url, "_blank", "noopener,noreferrer");
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function remove() {
    onPick(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  const status = file ? "Uploaded" : saved ? "Saved" : invalid ? "Missing" : required ? "Required" : "Optional";
  const tone = invalid ? "text-alert" : file || saved ? "text-ok" : required ? "text-warn" : "text-neutral-500";

  return (
    <div id={`seller-doc-${docKey}`} className={`border p-4 ${invalid || error ? "border-alert/40 bg-alert-soft" : "border-neutral-300"}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium">{label} {required ? "*" : "(optional)"}</p>
        <span className={`text-[11px] uppercase tracking-[0.12em] ${tone}`}>{status}</span>
      </div>
      {file ? (
        <div className="mt-3 flex gap-3">
          {thumb && <Image src={thumb} alt={`${label} preview`} width={64} height={80} unoptimized className="h-20 w-16 shrink-0 border border-neutral-200 object-cover" />}
          <div className="min-w-0 flex-1 space-y-2">
            <p className="truncate text-xs text-neutral-700" title={file.name}>{file.name}</p>
            <p className="text-[11px] text-neutral-500">{formatSize(file.size)} · {file.type === "application/pdf" ? "PDF" : file.type.replace("image/", "").toUpperCase()}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={view} className="border border-neutral-400 px-3 py-1 text-xs hover:bg-neutral-100">View</button>
              <button type="button" onClick={() => inputRef.current?.click()} className="border border-neutral-400 px-3 py-1 text-xs hover:bg-neutral-100">Replace</button>
              <button type="button" onClick={remove} className="border border-alert/40 px-3 py-1 text-xs text-alert hover:bg-alert-soft">Remove</button>
            </div>
          </div>
        </div>
      ) : saved ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="mr-auto min-w-0 truncate text-xs text-neutral-700" title={saved.name}>{saved.name}</p>
          <a href={`/api/seller/apply/documents/${docKey}`} target="_blank" rel="noopener noreferrer" className="border border-neutral-400 px-3 py-1 text-xs hover:bg-neutral-100">View</a>
          <button type="button" onClick={() => inputRef.current?.click()} className="border border-neutral-400 px-3 py-1 text-xs hover:bg-neutral-100">Replace</button>
          <button type="button" onClick={onRemoveSaved} className="border border-alert/40 px-3 py-1 text-xs text-alert hover:bg-alert-soft">Remove</button>
        </div>
      ) : (
        <button type="button" onClick={() => inputRef.current?.click()} className="mt-3 w-full border border-dashed border-neutral-400 px-3 py-4 text-xs text-neutral-600 hover:bg-neutral-50">
          Choose PDF, JPG or PNG
        </button>
      )}
      {error && <p className="mt-2 text-[11px] font-medium text-alert">{error}</p>}
      <input ref={inputRef} type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={(event) => onPick(event.target.files?.[0] ?? null)} />
    </div>
  );
}

export default function SellerApplyForm({ defaults, existing }: { defaults: Defaults; existing?: Existing }) {
  const router = useRouter();
  // A submitted application is prefilled. The bank account number is never sent back to the browser, so it is re-entered.
  const saved = existing?.values;
  const [values, setValues] = useState({
    businessName: saved?.businessName ?? "",
    contactName: saved?.contactName ?? defaults.contactName,
    phone: saved?.phone ?? defaults.phone,
    email: saved?.email ?? defaults.email,
    gstin: saved?.gstin ?? "",
    pan: saved?.pan ?? "",
    addressLine1: saved?.addressLine1 ?? "",
    city: saved?.city ?? "",
    state: saved?.state ?? "",
    pincode: saved?.pincode ?? "",
    bankAccountHolder: saved?.bankAccountHolder ?? "",
    bankAccountNumber: "",
    bankAccountNumberConfirm: "",
    bankIfsc: saved?.bankIfsc ?? "",
    consent: false,
  });
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [savedDocs, setSavedDocs] = useState<Record<string, SavedDoc>>(existing?.savedDocs ?? {});
  const [removedDocs, setRemovedDocs] = useState<string[]>([]);
  const [docErrors, setDocErrors] = useState<Record<string, string>>({});
  const [attempted, setAttempted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const editing = Boolean(existing);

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
  const docsNeeded = (values.gstin.trim() ? [...requiredDocs, "gstCertificate"] : [...requiredDocs]) as DocKey[];
  const requested = (existing?.requestedDocs ?? []) as DocKey[];
  // A requested document needs a new file even if an old one is saved.
  const docsMissing = [
    ...docsNeeded.filter((key) => !files[key] && !savedDocs[key] && !requested.includes(key)),
    ...requested.filter((key) => !files[key]),
  ];

  // Field problems. Empty required fields show after the first submit attempt; format mistakes show while typing.
  const issues: Partial<Record<FieldKey, Issue>> = {};
  const need = (key: FieldKey, value: string, label: string) => {
    if (!value.trim()) issues[key] = { message: `${label} is required`, live: false };
  };
  const check = (key: FieldKey, value: string, valid: boolean, message: string, requiredMessage?: string) => {
    if (!value.trim()) {
      if (requiredMessage) issues[key] = { message: requiredMessage, live: false };
    } else if (!valid) {
      issues[key] = { message, live: true };
    }
  };
  need("businessName", values.businessName, "Business name");
  need("contactName", values.contactName, "Contact person");
  check("phone", values.phone, checks.phone, "Enter a valid 10-digit mobile number", "Mobile is required");
  check("email", values.email, EMAIL.test(values.email.trim()), "Enter a valid email address", "Business email is required");
  check("pan", values.pan, checks.pan, "PAN looks wrong. Format: ABCDE1234F", "PAN is required");
  check("gstin", values.gstin, checks.gstin, "GSTIN looks wrong. It has 15 characters");
  need("addressLine1", values.addressLine1, "Address line");
  need("city", values.city, "City");
  need("state", values.state, "State");
  check("pincode", values.pincode, checks.pincode, "Pincode must be 6 digits", "Pincode is required");
  need("bankAccountHolder", values.bankAccountHolder, "Account holder name");
  check("bankAccountNumber", values.bankAccountNumber, checks.account, "Account number must be 6 to 18 digits", "Account number is required");
  check("bankAccountNumberConfirm", values.bankAccountNumberConfirm, checks.accountMatch, "Account numbers do not match", "Re-enter the account number");
  check("bankIfsc", values.bankIfsc, checks.ifsc, "IFSC looks wrong. Format: SBIN0001234", "IFSC is required");

  const problemCount = Object.keys(issues).length + docsMissing.length + (values.consent ? 0 : 1);
  const total = FIELD_ORDER.length + docsNeeded.length + 1;
  const readiness = Math.max(0, Math.round(((total - problemCount) / total) * 100));

  function firstProblemId(): string | null {
    const field = FIELD_ORDER.find((key) => issues[key]);
    if (field) return `seller-${field}`;
    if (docsMissing.length) return `seller-doc-${docsMissing[0]}`;
    if (!values.consent) return "seller-consent";
    return null;
  }

  function focusFirstProblem() {
    const id = firstProblemId();
    if (!id) return;
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    if (el instanceof HTMLElement) el.focus();
  }

  function pickFile(key: DocKey, file: File | null) {
    const label = KYC_DOCUMENT_LABELS[key];
    if (file && !ALLOWED_TYPES.includes(file.type)) {
      setDocErrors((prev) => ({ ...prev, [key]: `${label} must be a PDF, JPG or PNG file.` }));
      return;
    }
    if (file && file.size > MAX_MB * 1024 * 1024) {
      setDocErrors((prev) => ({ ...prev, [key]: `${label} must be ${MAX_MB} MB or smaller.` }));
      return;
    }
    setDocErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setFiles((prev) => ({ ...prev, [key]: file }));
  }

  function removeSaved(key: string) {
    setSavedDocs((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setRemovedDocs((prev) => (prev.includes(key) ? prev : [...prev, key]));
  }

  // Step 1: a review popup shows every detail. Nothing is sent until the seller ticks the confirmation.
  function openReview() {
    setAttempted(true);
    setError("");
    if (firstProblemId()) {
      window.setTimeout(focusFirstProblem, 0);
      return;
    }
    setConfirmed(false);
    setReviewOpen(true);
  }

  const reviewRows: [string, string][] = [
    ["Business name", values.businessName],
    ["Contact person", values.contactName],
    ["Mobile", values.phone],
    ["Business email", values.email],
    ["GSTIN", values.gstin.trim() || "Not registered"],
    ["PAN", values.pan.trim().toUpperCase()],
    ["Pickup address", [values.addressLine1, values.city, values.state, values.pincode].filter(Boolean).join(", ")],
    ["Account holder", values.bankAccountHolder],
    ["IFSC", values.bankIfsc.trim().toUpperCase()],
    ["Account number", `ending ${values.bankAccountNumber.replace(/\s+/g, "").slice(-4)}`],
  ];
  const reviewDocs: [string, string][] = (Object.keys(KYC_DOCUMENT_LABELS) as DocKey[]).map((key) => {
    const label = KYC_DOCUMENT_LABELS[key];
    const picked = files[key];
    if (picked) return [label, `New file: ${picked.name}`];
    const kept = savedDocs[key];
    if (kept) return [label, `Saved: ${kept.name}`];
    return [label, docsNeeded.includes(key) ? "Missing" : "Not uploaded (optional)"];
  });

  // Step 2: the final submit, only after the review popup is confirmed.
  async function submit() {
    if (firstProblemId()) {
      setReviewOpen(false);
      setAttempted(true);
      window.setTimeout(focusFirstProblem, 0);
      return;
    }
    const body = new FormData();
    for (const [key, value] of Object.entries(values)) body.append(key, String(value));
    for (const [key, file] of Object.entries(files)) if (file) body.append(key, file);
    for (const key of removedDocs) body.append("removeDocs", key);

    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/seller/apply", { method: "POST", body });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not submit your application.");
      setReviewOpen(false);
      // The page switches to the status view, which lists the submitted details and has an Edit button.
      router.replace("/sell?submitted=1");
      router.refresh();
    } catch (err) {
      setReviewOpen(false);
      setError(err instanceof Error ? err.message : "Could not submit your application.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <form
        onSubmit={(event: FormEvent<HTMLFormElement>) => {
          event.preventDefault();
          openReview();
        }}
        className="space-y-10 border border-[#8F887E]/30 bg-white p-6 text-[#1a1a1a] shadow-[0_24px_48px_-32px_rgba(26,26,26,0.35)] sm:p-10"
        noValidate
      >
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-neutral-600">
            <span>{editing ? "Editing application" : "Application progress"}</span>
            <span className={readiness === 100 ? "text-ok" : ""}>{readiness}% ready</span>
          </div>
          <div className="h-1.5 w-full bg-neutral-200" aria-hidden="true">
            <div className={`h-full transition-all duration-500 ${readiness === 100 ? "bg-ok" : "bg-[#8F887E]"}`} style={{ width: `${readiness}%` }} />
          </div>
        </div>

        {editing && (
          <p className="border border-[#8F887E]/40 bg-[#F8F6F1] p-3 text-sm text-neutral-800">
            You are editing your submitted application. Saving sends it back for review.
          </p>
        )}
        {error && <p role="alert" className="border border-alert/40 bg-alert-soft p-3 text-sm text-alert">{error}</p>}

        <section className="grid gap-5 sm:grid-cols-2">
          <SectionHead n="01" title="Business details" />
          <TextField name="businessName" label="Business name" required value={values.businessName} onChange={(v) => set("businessName", v)} issue={issues.businessName} attempted={attempted} className="sm:col-span-2" />
          <TextField name="contactName" label="Contact person" required value={values.contactName} onChange={(v) => set("contactName", v)} issue={issues.contactName} attempted={attempted} />
          <TextField name="phone" label="Mobile" required inputMode="numeric" value={values.phone} onChange={(v) => set("phone", v)} issue={issues.phone} attempted={attempted} hint="10 digits, starts with 6 to 9" />
          <TextField name="email" label="Business email" required type="email" value={values.email} onChange={(v) => set("email", v)} issue={issues.email} attempted={attempted} className="sm:col-span-2" />
        </section>

        <section className="grid gap-5 sm:grid-cols-2">
          <SectionHead n="02" title="Tax details" />
          <TextField name="pan" label="PAN" required uppercase placeholder="ABCDE1234F" value={values.pan} onChange={(v) => set("pan", v)} issue={issues.pan} attempted={attempted} hint="Format ABCDE1234F" />
          <TextField name="gstin" label="GSTIN (if registered)" uppercase placeholder="22AAAAA0000A1Z5" value={values.gstin} onChange={(v) => set("gstin", v)} issue={issues.gstin} attempted={attempted} hint="Leave blank if not registered" />
        </section>

        <section className="grid gap-5 sm:grid-cols-2">
          <SectionHead n="03" title="Pickup address" note="Our courier collects orders here" />
          <TextField name="addressLine1" label="Address line" required value={values.addressLine1} onChange={(v) => set("addressLine1", v)} issue={issues.addressLine1} attempted={attempted} className="sm:col-span-2" />
          <TextField name="city" label="City" required value={values.city} onChange={(v) => set("city", v)} issue={issues.city} attempted={attempted} />
          <TextField name="state" label="State" required value={values.state} onChange={(v) => set("state", v)} issue={issues.state} attempted={attempted} />
          <TextField name="pincode" label="Pincode" required inputMode="numeric" value={values.pincode} onChange={(v) => set("pincode", v)} issue={issues.pincode} attempted={attempted} hint="6 digits" />
        </section>

        <section className="grid gap-5 sm:grid-cols-2">
          <SectionHead n="04" title="Payout bank account" note="Stored encrypted" />
          <TextField name="bankAccountHolder" label="Account holder name" required value={values.bankAccountHolder} onChange={(v) => set("bankAccountHolder", v)} issue={issues.bankAccountHolder} attempted={attempted} className="sm:col-span-2" />
          <TextField name="bankIfsc" label="IFSC" required uppercase placeholder="SBIN0001234" value={values.bankIfsc} onChange={(v) => set("bankIfsc", v)} issue={issues.bankIfsc} attempted={attempted} hint="Format SBIN0001234" />
          <div />
          <TextField name="bankAccountNumber" label="Account number" required inputMode="numeric" value={values.bankAccountNumber} onChange={(v) => set("bankAccountNumber", v)} issue={issues.bankAccountNumber} attempted={attempted} hint={editing ? "Enter again for security" : "Only the last 4 digits are shown to our team"} />
          <TextField name="bankAccountNumberConfirm" label="Re-enter account number" required inputMode="numeric" value={values.bankAccountNumberConfirm} onChange={(v) => set("bankAccountNumberConfirm", v)} issue={issues.bankAccountNumberConfirm} attempted={attempted} hint="Must match" />
        </section>

        <section className="space-y-4">
          <SectionHead n="05" title="Documents" note={`PDF, JPG or PNG, up to ${MAX_MB} MB each`} />
          <p className="text-xs text-neutral-600">Documents are stored privately and never shown publicly.</p>
          {(Object.keys(KYC_DOCUMENT_LABELS) as DocKey[]).map((key) => (
            <DocumentRow
              key={key}
              docKey={key}
              label={requested.includes(key) ? `${KYC_DOCUMENT_LABELS[key]} · new copy needed` : KYC_DOCUMENT_LABELS[key]}
              required={docsNeeded.includes(key) || requested.includes(key)}
              file={files[key] ?? null}
              saved={savedDocs[key] ?? null}
              invalid={attempted && docsMissing.includes(key)}
              error={docErrors[key]}
              onRemoveSaved={() => removeSaved(key)}
              onPick={(file) => pickFile(key, file)}
            />
          ))}
        </section>

        <section className="space-y-4 border-t border-[#8F887E]/30 pt-6">
          <SectionHead n="06" title="Confirm" />
          <div>
            <label className={`flex items-start gap-3 text-sm ${attempted && !values.consent ? "text-alert" : "text-neutral-700"}`}>
              <input id="seller-consent" type="checkbox" className="mt-1 accent-[#8F887E]" checked={values.consent} onChange={(e) => set("consent", e.target.checked)} />
              <span>I confirm these details are accurate, I accept the seller terms, and I consent to JEEVA verifying my documents and using my bank details only for payouts.</span>
            </label>
          </div>
          {attempted && problemCount > 0 && (
            <p role="alert" className="text-sm font-medium text-alert">
              {problemCount} {problemCount === 1 ? "item needs" : "items need"} attention. Fix the red fields above first.
            </p>
          )}
          <button type="button" onClick={openReview} disabled={submitting} className="w-full bg-[#8F887E] px-6 py-4 text-xs font-semibold uppercase tracking-[0.18em] text-white transition hover:bg-[#737067] disabled:opacity-50">
            {editing ? "Review changes" : "Review application"}
          </button>
        </section>
      </form>

      {reviewOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="seller-review-title">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto bg-white p-6 text-[#1a1a1a] sm:p-8">
            <h2 id="seller-review-title" className="font-display text-2xl">Review your application</h2>
            <p className="mt-2 text-xs text-neutral-600">Check every detail below. You can edit the application again after you submit.</p>
            <dl className="mt-6 divide-y divide-neutral-200 text-sm">
              {reviewRows.map(([label, value]) => (
                <div key={label} className="grid gap-1 py-2 sm:grid-cols-[180px_1fr]">
                  <dt className="text-neutral-500">{label}</dt>
                  <dd className="break-words font-medium">{value || "—"}</dd>
                </div>
              ))}
            </dl>
            <h3 className="mt-6 font-display text-lg">Documents</h3>
            <dl className="mt-2 divide-y divide-neutral-200 text-sm">
              {reviewDocs.map(([label, value]) => (
                <div key={label} className="grid gap-1 py-2 sm:grid-cols-[180px_1fr]">
                  <dt className="text-neutral-500">{label}</dt>
                  <dd className={value === "Missing" ? "font-medium text-alert" : "font-medium"}>{value}</dd>
                </div>
              ))}
            </dl>
            <label className="mt-6 flex items-start gap-3 text-sm text-neutral-700">
              <input type="checkbox" className="mt-1 accent-[#8F887E]" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
              <span>I have checked every detail and document above, and they are correct.</span>
            </label>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              <button type="button" onClick={() => setReviewOpen(false)} className="border border-neutral-400 px-6 py-3 text-xs uppercase tracking-[0.16em] hover:bg-neutral-100">Edit details</button>
              <button type="button" onClick={submit} disabled={!confirmed || submitting} className="flex-1 bg-[#8F887E] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-[#737067] disabled:opacity-50">
                {submitting ? "Saving…" : editing ? "Save changes" : "Submit application"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
