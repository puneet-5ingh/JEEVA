"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAdminLive } from "@/lib/admin-live";

type StatusTab = "PENDING" | "MORE_INFO" | "APPROVED" | "REJECTED";

type Application = {
  id: string;
  status: StatusTab;
  businessName: string;
  contactName: string;
  phone: string;
  email: string;
  gstin: string | null;
  pan: string;
  addressLine1: string;
  city: string;
  state: string;
  pincode: string;
  bankAccountHolder: string;
  bankAccountLast4: string;
  bankIfsc: string;
  documents: Record<string, unknown> | null;
  adminNote: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  createdAt: string;
  sellerId: string | null;
  user: { email: string };
};

type Detail = {
  application: {
    id: string;
    status: StatusTab;
    businessName: string;
    contactName: string;
    email: string;
    phone: string;
    gstin: string | null;
    pan: string;
    bankIfsc: string;
    documents: Record<string, unknown> | null;
    sellerId: string | null;
  };
  duplicates: {
    applications: { id: string; businessName: string; status: StatusTab; createdAt: string }[];
    sellers: { id: string; name: string; businessName: string | null; status: string }[];
  };
  history: { action: string; createdAt: string; actor: string; note: string | null }[];
};

const DOCUMENT_LABELS: Record<string, string> = {
  gstCertificate: "GST registration certificate",
  panCard: "PAN card",
  addressProof: "Address proof",
  cancelledCheque: "Cancelled cheque / bank proof",
};

const PATTERNS = {
  pan: /^[A-Z]{5}[0-9]{4}[A-Z]$/,
  gstin: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
  ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/,
  pincode: /^[0-9]{6}$/,
  phone: /^[6-9][0-9]{9}$/,
};

const inputClass =
  "w-full border border-[#B99A68]/25 bg-[#090909] px-3 py-2 text-sm text-[#F5F0E7] outline-none focus:border-[#B99A68]";
const buttonClass =
  "border border-[#B99A68]/40 px-3 py-2 text-xs uppercase tracking-wider text-[#D9BD8D] transition hover:border-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-50";
const primaryButton =
  "bg-[#B99A68] px-5 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#090909] transition hover:bg-[#D9BD8D] disabled:cursor-not-allowed disabled:opacity-50";

const STATUS_STYLE: Record<StatusTab, string> = {
  PENDING: "border-warn/40 text-warn",
  MORE_INFO: "border-[#D4AF72]/50 text-[#E7C990]",
  APPROVED: "border-ok/40 text-ok",
  REJECTED: "border-alert/40 text-alert",
};

const ACTION_LABEL: Record<string, string> = {
  SELLER_APPLICATION_APPROVED: "Approved",
  SELLER_APPLICATION_REJECTED: "Rejected",
  SELLER_APPLICATION_MORE_INFO: "More documents asked",
  SELLER_APPLICATION_RESUBMITTED: "Applicant re-uploaded documents",
};

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function daysSince(value: string) {
  return Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
}

const REVIEW_ITEMS: { key: string; label: string }[] = [
  { key: "contact", label: "Contact name matches the application" },
  { key: "loginEmail", label: "Login email is correct" },
  { key: "businessEmail", label: "Business email is reachable" },
  { key: "phone", label: "Phone number is correct" },
  { key: "gstin", label: "GSTIN checked (or confirmed not required)" },
  { key: "pan", label: "PAN matches the business" },
  { key: "address", label: "Pickup address is complete and in the right state" },
  { key: "bank", label: "Bank account holder and IFSC match" },
];
export default function SellerApplicationsManager() {
  const [tab, setTab] = useState<StatusTab>("PENDING");
  const [counts, setCounts] = useState<Record<StatusTab, number>>({ PENDING: 0, MORE_INFO: 0, APPROVED: 0, REJECTED: 0 });
  const [applications, setApplications] = useState<Application[]>([]);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [duplicateOverride, setDuplicateOverride] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [infoNote, setInfoNote] = useState("");
  const [infoDocs, setInfoDocs] = useState<string[]>([]);
  const [reviewed, setReviewed] = useState<Record<string, boolean>>({});
  const tickBox = (key: string, name: string) => (
    <input
      type="checkbox"
      aria-label={`${name} checked`}
      title={`Mark ${name} as checked`}
      className="h-4 w-4 shrink-0 cursor-pointer accent-[#B99A68]"
      checked={Boolean(reviewed[key])}
      onChange={(event) => setReviewed((current) => ({ ...current, [key]: event.target.checked }))}
    />
  );
  const [adminNote, setAdminNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const seenPending = useRef<number | null>(null);

  // quiet = background refresh: no loading flash, and it never resets the review popup or the filters.
  const fetchList = useCallback(async (quiet: boolean) => {
    if (!quiet) setLoading(true);
    try {
      const params = new URLSearchParams({ status: tab });
      if (debouncedQuery) params.set("q", debouncedQuery);
      const response = await fetch(`/api/admin/seller-applications?${params.toString()}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not load applications.");
      const nextCounts = result.counts as Record<StatusTab, number>;
      if (quiet && seenPending.current !== null && nextCounts.PENDING > seenPending.current) {
        const added = nextCounts.PENDING - seenPending.current;
        setNotice(`${added} new seller application${added > 1 ? "s" : ""} received.`);
      }
      seenPending.current = nextCounts.PENDING;
      setApplications(result.applications as Application[]);
      setCounts(nextCounts);
      setLastUpdated(new Date());
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load applications.");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [tab, debouncedQuery]);

  const load = useCallback(() => fetchList(false), [fetchList]);
  const quietLoad = useCallback(() => fetchList(true), [fetchList]);

  // Seller applications arrive at any time, so this list polls itself every 10 seconds
  // and also refreshes when the owner comes back to the tab.
  useAdminLive(quietLoad);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") void fetchList(true);
    };
    const timer = window.setInterval(tick, 10000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [fetchList]);

  // Close the review popup with the Escape key.
  useEffect(() => {
    if (!selectedId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId]);


  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      const response = await fetch(`/api/admin/seller-applications/${id}`, { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not load the application.");
      setDetail(result as Detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the application.");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  useEffect(() => {
    setReviewed({});
  }, [selectedId]);

  const selected = applications.find((item) => item.id === selectedId) ?? null;

  const checks = useMemo(() => {
    if (!selected) return [];
    const documents = (detail?.application.documents ?? selected.documents ?? {}) as Record<string, unknown>;
    const uploaded = Object.keys(DOCUMENT_LABELS).filter((key) => Boolean(documents[key])).length;
    const duplicateCount = (detail?.duplicates.applications.length ?? 0) + (detail?.duplicates.sellers.length ?? 0);
    return [
      { label: "PAN format is valid", ok: PATTERNS.pan.test(selected.pan), blocking: true },
      { label: "GSTIN format is valid (if provided)", ok: !selected.gstin || PATTERNS.gstin.test(selected.gstin), blocking: true },
      { label: "IFSC format is valid", ok: PATTERNS.ifsc.test(selected.bankIfsc), blocking: true },
      { label: "Pincode is 6 digits", ok: PATTERNS.pincode.test(selected.pincode), blocking: true },
      { label: "Mobile number is valid", ok: PATTERNS.phone.test(selected.phone), blocking: true },
      { label: "No duplicate PAN, GSTIN, phone or email", ok: duplicateCount === 0, blocking: true, overridable: true },
      { label: `Documents uploaded (${uploaded} of ${Object.keys(DOCUMENT_LABELS).length})`, ok: uploaded === Object.keys(DOCUMENT_LABELS).length, blocking: false },
    ];
  }, [selected, detail]);

  const blockingFailures = checks.filter((check) => check.blocking && !check.ok && !(check.overridable && duplicateOverride));
  const docSource = (detail?.application.documents ?? selected?.documents ?? {}) as Record<string, unknown>;
  const presentDocKeys = Object.keys(DOCUMENT_LABELS).filter((key) => Boolean(docSource[key]));
  const documentsDone = presentDocKeys.length > 0 && presentDocKeys.every((key) => Boolean(reviewed[`doc:${key}`]));
  const REVIEW_TOTAL = REVIEW_ITEMS.length + 1;
  const reviewedCount = REVIEW_ITEMS.filter((item) => Boolean(reviewed[item.key])).length + (documentsDone ? 1 : 0);
  const allReviewed = reviewedCount === REVIEW_TOTAL;
  const canApprove = selected?.status === "PENDING" && !detailLoading && blockingFailures.length === 0 && allReviewed;

  function selectApplication(application: Application) {
    setSelectedId(application.id);
    setRejectNote("");
    setAdminNote("");
    setDuplicateOverride(false);
    setError("");
    setNotice("");
  }

  async function act(action: "approve" | "reject" | "request_info") {
    if (!selected) return;
    if (action === "approve") {
      const confirmed = window.confirm(
        `Approve ${selected.businessName}? This creates a supplier profile linked to ${selected.user.email} and adds the pickup address from the application.`,
      );
      if (!confirmed) return;
    }
    if (action === "request_info" && !infoNote.trim() && infoDocs.length === 0) {
      setError("Pick the documents needed or write what the applicant should correct.");
      return;
    }
    if (action === "reject" && !rejectNote.trim()) {
      setError("Write a rejection reason. The applicant will see it.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/seller-applications/${selected.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "request_info"
            ? { action, note: infoNote.trim(), docs: infoDocs }
            : { action, note: action === "reject" ? rejectNote.trim() : adminNote.trim() },
        ),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Could not update the application.");
      setNotice(
        action === "approve"
          ? "Approved. The supplier profile is ready. Verify the pickup address in Shiprocket before the first shipment."
          : action === "request_info"
            ? "Sent. The applicant has been asked for the documents and will see what to upload."
            : "Application rejected.",
      );
      setSelectedId(null);
      setInfoNote("");
      setInfoDocs([]);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the application.");
    } finally {
      setBusy(false);
    }
  }

  const documents = (detail?.application.documents ?? selected?.documents ?? {}) as Record<string, unknown>;
  const duplicateCount = (detail?.duplicates.applications.length ?? 0) + (detail?.duplicates.sellers.length ?? 0);

  return (
    <div className="space-y-8">
      <section aria-live="polite" className={`flex flex-wrap items-center justify-between gap-3 border px-4 py-3 text-sm ${counts.PENDING ? "border-[#B99A68]/40 bg-[#171512] text-[#F5F0E7]" : "border-ok/40 bg-[#171512] text-ok"}`}>
        <span>{counts.PENDING ? `${counts.PENDING} seller applications are waiting for review` : "No seller application is waiting for review"}</span>
        <span className="text-[10px] uppercase tracking-[0.16em] text-[#B99A68]">Live · applications</span>
      </section>

      <section className="border border-[#B99A68]/25 bg-gradient-to-r from-[#17140F] via-[#111111] to-[#111111] px-5 py-4">
        <p className="text-[9px] uppercase tracking-[0.24em] text-[#B99A68]">Applications brief · live</p>
        <p className="mt-2 text-sm leading-6 text-[#E7DCCB]">{counts.PENDING} pending · {counts.MORE_INFO} waiting for documents · {counts.APPROVED} approved · {counts.REJECTED} rejected.</p>
      </section>

      <section className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        {(["PENDING", "MORE_INFO", "APPROVED", "REJECTED"] as StatusTab[]).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => {
              setTab(item);
              setSelectedId(null);
            }}
            className={`border p-4 text-left transition ${tab === item ? "border-[#D9BD8D] bg-[#1a160f]" : "border-[#B99A68]/25 bg-[#111111] hover:border-[#D9BD8D]/70"}`}
          >
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#A7A198]">{item === "MORE_INFO" ? "Documents asked" : item.charAt(0) + item.slice(1).toLowerCase()}</p>
            <p className="mt-2 font-display text-3xl text-[#D9BD8D]">{counts[item].toLocaleString("en-IN")}</p>
          </button>
        ))}
      </section>

      <section className="flex flex-wrap items-center gap-3">
        <input
          className={`${inputClass} max-w-md`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search business, email, phone, GSTIN or PAN"
          aria-label="Search applications"
        />
        <div className="ml-auto flex items-center gap-3 text-xs text-[#A7A198]">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-ok" aria-hidden="true" />
            Live{lastUpdated ? ` · ${lastUpdated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}` : ""}
          </span>
          <button type="button" onClick={() => void fetchList(false)} className="border border-[#B99A68]/40 px-3 py-1.5 uppercase tracking-[0.14em] text-[#B99A68] hover:bg-[#B99A68]/10">
            Refresh
          </button>
        </div>
        {tab === "PENDING" && counts.PENDING > 0 && (
          <p className="text-xs text-[#A7A198]">Oldest first. Applications waiting more than 2 days are marked in amber.</p>
        )}
      </section>

      {error && <p role="alert" className="border border-alert/30 bg-alert-soft p-3 text-sm text-alert">{error}</p>}
      {notice && <p role="status" className="border border-ok/30 bg-ok-soft p-3 text-sm text-ok">{notice}</p>}

      <div className="grid grid-cols-1 gap-6">
        <section className="overflow-x-auto border border-[#B99A68]/25 bg-[#111111] p-4">
          {loading ? (
            <p className="p-4 text-sm text-[#A7A198]">Loading applications…</p>
          ) : applications.length === 0 ? (
            <p className="p-4 text-sm text-[#A7A198]">No {tab.toLowerCase()} applications{debouncedQuery ? " match this search" : ""}.</p>
          ) : (
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">
                <tr className="border-b border-[#B99A68]/20">
                  <th className="py-3 pr-4 font-normal">Sr. No.</th>
                  <th className="py-3 pr-4 font-normal">Business</th>
                  <th className="py-3 pr-4 font-normal">Contact</th>
                  <th className="py-3 pr-4 font-normal">Tax IDs</th>
                  <th className="py-3 pr-4 font-normal">Submitted</th>
                  <th className="py-3 font-normal">Status</th>
                </tr>
              </thead>
              <tbody>
                {applications.map((application, index) => {
                  const waiting = application.status === "PENDING" ? daysSince(application.createdAt) : null;
                  return (
                    <tr
                      key={application.id}
                      onClick={() => selectApplication(application)}
                      className={`cursor-pointer border-b border-[#B99A68]/10 transition hover:bg-[#1a160f] ${selectedId === application.id ? "bg-[#1a160f]" : ""}`}
                    >
                      <td className="py-3 pr-4 tabular-nums text-[#A7A198]">{index + 1}</td>
                      <td className="py-3 pr-4">
                        <p className="text-[#F5F0E7]">{application.businessName}</p>
                        <p className="text-xs text-[#8F887E]">{application.city}, {application.state}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#A7A198]">
                        {application.contactName}
                        <p>{application.user.email}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#A7A198]">
                        GST: {application.gstin || "—"}
                        <p>PAN: {application.pan}</p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#A7A198]">
                        {formatDate(application.createdAt)}
                        {waiting !== null && waiting >= 2 && <p className="text-warn">Waiting {waiting} days</p>}
                      </td>
                      <td className="py-3">
                        <span className={`border px-2 py-1 text-[10px] uppercase tracking-wider ${STATUS_STYLE[application.status]}`}>{application.status === "MORE_INFO" ? "Docs asked" : application.status}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        {selected && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-3 sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-label="Seller application review"
            onClick={() => setSelectedId(null)}
          >
          <aside onClick={(event) => event.stopPropagation()} className="w-full max-w-3xl space-y-5 border border-[#B99A68]/25 bg-[#111111] p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#B99A68]">Application review</p>
                <h2 className="mt-2 font-display text-2xl">{selected.businessName}</h2>
              </div>
              <button type="button" className={buttonClass} onClick={() => setSelectedId(null)}>Close</button>
            </div>

            {duplicateCount > 0 && (
              <div className="border border-warn/40 bg-warn-soft p-4 text-sm text-warn">
                <p className="font-semibold">Possible duplicate: {duplicateCount} record(s) share a PAN, GSTIN, phone or email.</p>
                <ul className="mt-2 space-y-1 text-xs text-warn/80">
                  {detail?.duplicates.applications.map((item) => (
                    <li key={item.id}>Application: {item.businessName} ({item.status.toLowerCase()}, {formatDate(item.createdAt)})</li>
                  ))}
                  {detail?.duplicates.sellers.map((item) => (
                    <li key={item.id}>Existing supplier: {item.businessName || item.name} ({item.status.toLowerCase()})</li>
                  ))}
                </ul>
              </div>
            )}

            <dl className="grid grid-cols-[120px_1fr_auto] items-center gap-x-3 gap-y-2 text-sm">
              <dt className="text-[#8F887E]">Contact</dt><dd>{selected.contactName}</dd><span className="flex justify-end">{tickBox("contact", "Contact")}</span>
              <dt className="text-[#8F887E]">Login email</dt><dd>{selected.user.email}</dd><span className="flex justify-end">{tickBox("loginEmail", "Login email")}</span>
              <dt className="text-[#8F887E]">Business email</dt><dd>{selected.email}</dd><span className="flex justify-end">{tickBox("businessEmail", "Business email")}</span>
              <dt className="text-[#8F887E]">Phone</dt><dd>{selected.phone}</dd><span className="flex justify-end">{tickBox("phone", "Phone")}</span>
              <dt className="text-[#8F887E]">GSTIN</dt><dd>{selected.gstin || "Not provided"}</dd><span className="flex justify-end">{tickBox("gstin", "GSTIN")}</span>
              <dt className="text-[#8F887E]">PAN</dt><dd>{selected.pan}</dd><span className="flex justify-end">{tickBox("pan", "PAN")}</span>
              <dt className="text-[#8F887E]">Address</dt><dd>{selected.addressLine1}, {selected.city}, {selected.state} {selected.pincode}</dd><span className="flex justify-end">{tickBox("address", "Address")}</span>
              <dt className="text-[#8F887E]">Bank account</dt><dd>{selected.bankAccountHolder} · ending {selected.bankAccountLast4} · {selected.bankIfsc}</dd><span className="flex justify-end">{tickBox("bank", "Bank account")}</span>
            </dl>

            <div>
              <p className="mb-2 text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Documents</p>
              <ul className="space-y-1 text-sm">
                {Object.entries(DOCUMENT_LABELS).map(([key, label]) => (
                  <li key={key} className="flex justify-between gap-3">
                    <span className="text-[#A7A198]">{label}</span>
                    <span className="flex items-center gap-3">
                      {documents[key] ? (
                        <a href={`/api/admin/seller-applications/${selected.id}/documents/${key}`} target="_blank" rel="noopener noreferrer" className="text-ok underline">View</a>
                      ) : (
                        <span className="text-warn">Missing</span>
                      )}
                      {documents[key] ? tickBox(`doc:${key}`, label) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            {selected.status === "PENDING" && (
              <div className="border border-[#B99A68]/25 bg-[#0d0c0a] p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Review checklist</p>
                  <p className="text-xs text-[#E7DCCB]">{reviewedCount} of {REVIEW_TOTAL} checked</p>
                </div>
                <div className="mb-3 h-1 w-full bg-[#2a251d]">
                  <div className="h-1 bg-[#B99A68] transition-all" style={{ width: `${(reviewedCount / REVIEW_TOTAL) * 100}%` }} />
                </div>
                <div className="mt-3 flex gap-2">
                  <button type="button" className={buttonClass} onClick={() => setReviewed(Object.fromEntries([...REVIEW_ITEMS.map((item) => [item.key, true]), ...presentDocKeys.map((key) => [`doc:${key}`, true])]))}>Check all</button>
                  <button type="button" className={buttonClass} onClick={() => setReviewed({})}>Clear</button>
                </div>
              </div>
            )}
            {selected.status === "PENDING" && (
              <div className="space-y-2 border-t border-[#B99A68]/20 pt-5">
                <p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Pre-approval checks</p>
                {detailLoading ? (
                  <p className="text-xs text-[#8F887E]">Checking for duplicates…</p>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {checks.map((check) => (
                      <li key={check.label} className={`flex justify-between gap-3 ${check.ok ? "text-ok" : check.blocking ? "text-alert" : "text-warn"}`}>
                        <span>{check.label}</span>
                        <span>{check.ok ? "OK" : check.blocking ? "Fix first" : "Pending"}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {duplicateCount > 0 && (
                  <label className="flex items-start gap-2 pt-2 text-xs text-[#A7A198]">
                    <input type="checkbox" className="mt-0.5 accent-[#B99A68]" checked={duplicateOverride} onChange={(event) => setDuplicateOverride(event.target.checked)} />
                    I checked the matches above and they are different businesses.
                  </label>
                )}
              </div>
            )}

            {selected.status === "PENDING" ? (
              <div className="space-y-4 border-t border-[#B99A68]/20 pt-5">
                <label className="block text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">
                  Internal note (optional, saved on approval too)
                  <textarea className={`${inputClass} mt-2`} rows={2} maxLength={1000} value={adminNote} onChange={(event) => setAdminNote(event.target.value)} />
                </label>
                <button type="button" className={`${primaryButton} w-full`} disabled={busy || !canApprove} onClick={() => act("approve")}>
                  {busy ? "Working…" : canApprove ? "Approve and create supplier" : !allReviewed && blockingFailures.length === 0 ? `Check ${REVIEW_TOTAL - reviewedCount} more item(s) to approve` : `Fix ${blockingFailures.length} item(s) to approve`}
                </button>
                <div className="border border-[#D4AF72]/30 bg-[#14110b] p-4">
                  <p className="text-[10px] uppercase tracking-[0.18em] text-[#E7C990]">More documents required</p>
                  <p className="mt-1 text-xs text-[#A7A198]">The applicant sees this, uploads again, and the application comes back here for review.</p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {Object.entries(DOCUMENT_LABELS).map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 text-xs text-[#D6CFC4]">
                        <input
                          type="checkbox"
                          className="accent-[#D4AF72]"
                          checked={infoDocs.includes(key)}
                          onChange={(event) => setInfoDocs((current) => (event.target.checked ? [...current, key] : current.filter((item) => item !== key)))}
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                  <textarea className={`${inputClass} mt-3`} rows={2} maxLength={1000} value={infoNote} onChange={(event) => setInfoNote(event.target.value)} placeholder="e.g. The PAN card photo is blurred. Please upload a clear scan." />
                  <button type="button" className={`${buttonClass} mt-3 w-full`} disabled={busy} onClick={() => act("request_info")}>Ask for documents</button>
                </div>
                <label className="block text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">
                  Rejection reason (shown to the applicant)
                  <textarea className={`${inputClass} mt-2`} rows={3} maxLength={1000} value={rejectNote} onChange={(event) => setRejectNote(event.target.value)} placeholder="e.g. GSTIN certificate is unreadable. Please upload a clear copy." />
                </label>
                <button type="button" className={`${buttonClass} w-full`} disabled={busy} onClick={() => act("reject")}>Reject application</button>
              </div>
            ) : (
              <div className="border-t border-[#B99A68]/20 pt-5 text-sm text-[#A7A198]">
                <p>Reviewed {formatDate(selected.reviewedAt)} by {selected.reviewedBy || "owner"}.</p>
                {selected.adminNote && <p className="mt-2">Note: {selected.adminNote}</p>}
                {selected.sellerId && <p className="mt-2 text-ok">Supplier profile created.</p>}
              </div>
            )}

            {detail && detail.history.length > 0 && (
              <div className="border-t border-[#B99A68]/20 pt-5">
                <p className="mb-2 text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">History</p>
                <ul className="space-y-2 text-xs text-[#A7A198]">
                  {detail.history.map((entry, index) => (
                    <li key={`${entry.action}-${index}`} className="flex justify-between gap-3">
                      <span>{ACTION_LABEL[entry.action] ?? entry.action}{entry.note ? ` — ${entry.note}` : ""}</span>
                      <span className="text-right">{formatDate(entry.createdAt)} · {entry.actor}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
          </div>
        )}
      </div>
    </div>
  );
}
