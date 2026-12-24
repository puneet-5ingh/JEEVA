"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAdminLive } from "@/lib/admin-live";
import { reportReasonLabel } from "@/lib/content-reports";

type Review = {
  id: string; rating: number; title: string | null; body: string | null; photos?: string[]; status: string; createdAt: string;
  product: { id: string; title: string; slug: string; seller: { businessName: string | null; name: string } | null };
  user: { name: string | null };
};
type Report = {
  id: string; targetType: "PRODUCT" | "REVIEW"; targetId: string; reason: string; details: string | null; status: string; resolutionNote: string | null; createdAt: string;
  product: { id: string; title: string; slug: string; status: string; seller: { businessName: string | null; name: string } | null } | null;
  review: { id: string; rating: number; title: string | null; body: string | null; status: string; product: { title: string; slug: string } } | null;
};

const ghost = "border border-[#0A0A0A]/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-[#0A0A0A] transition hover:bg-[#0A0A0A]/10 disabled:opacity-40";
const danger = "border border-red-500/40 px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] text-red-800 transition hover:bg-red-50/30 disabled:opacity-40";
const primary = "bg-[#0A0A0A] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#FFFFFF] transition hover:bg-[#0A0A0A] disabled:opacity-40";
const when = (value: string) => new Date(value).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" });
const stars = (n: number) => "★".repeat(n) + "☆".repeat(Math.max(0, 5 - n));

export default function ModerationManager() {
  const [tab, setTab] = useState<"reviews" | "reports">("reviews");
  const [reviewStatus, setReviewStatus] = useState<"PENDING" | "PUBLISHED" | "HIDDEN">("PENDING");
  const [reportStatus, setReportStatus] = useState<"open" | "closed">("open");
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewCounts, setReviewCounts] = useState<Record<string, number>>({});
  const [reports, setReports] = useState<Report[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const [r1, r2] = await Promise.all([
        fetch(`/api/admin/reviews?status=${reviewStatus}`, { cache: "no-store" }).then((r) => r.json()),
        fetch(`/api/admin/reports?status=${reportStatus}`, { cache: "no-store" }).then((r) => r.json()),
      ]);
      if (r1.error || r2.error) throw new Error(r1.error || r2.error);
      setReviews(r1.reviews);
      setReviewCounts(r1.counts ?? {});
      setReports(r2.reports);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load moderation queues.");
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [reviewStatus, reportStatus]);

  useEffect(() => { void load(); }, [load]);
  useAdminLive(() => load(true));

  async function patch(url: string, body: Record<string, unknown>, key: string) {
    setBusy(key);
    setError("");
    try {
      const response = await fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Could not save.");
      await load(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(null);
    }
  }

  const openReports = reports.filter((r) => r.status === "OPEN");
  // Several buyers can report the same item. Show it once, with the count.
  const grouped = Object.values(
    reports.reduce<Record<string, { first: Report; count: number; reasons: Set<string> }>>((acc, report) => {
      const key = `${report.targetType}:${report.targetId}:${report.status}`;
      const entry = acc[key] ?? { first: report, count: 0, reasons: new Set<string>() };
      entry.count += 1;
      entry.reasons.add(reportReasonLabel(report.reason));
      acc[key] = entry;
      return acc;
    }, {}),
  );

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap gap-2" aria-label="Moderation queues">
        {([["reviews", `Review approvals (${reviewCounts.PENDING ?? 0})`], ["reports", `Buyer reports (${reportStatus === "open" ? openReports.length : "…"})`]] as const).map(([key, label]) => (
          <button key={key} type="button" onClick={() => setTab(key)} aria-pressed={tab === key} className={`border px-4 py-2 text-[10px] uppercase tracking-[0.18em] ${tab === key ? "border-[#0A0A0A] bg-[#0A0A0A]/10 text-[#0A0A0A]" : "border-[#0A0A0A]/25 text-[#5C5C5C]"}`}>{label}</button>
        ))}
      </nav>
      {error && <p role="alert" className="border border-red-500/30 bg-red-50/20 p-3 text-sm text-red-800">{error}</p>}

      {tab === "reviews" ? (
        <section className="space-y-3">
          <div className="flex flex-wrap gap-2 text-xs">
            {(["PENDING", "PUBLISHED", "HIDDEN"] as const).map((s) => (
              <button key={s} type="button" onClick={() => setReviewStatus(s)} className={`border px-3 py-1.5 ${reviewStatus === s ? "border-[#0A0A0A] text-[#0A0A0A]" : "border-black/10 text-[#5C5C5C]"}`}>{s.toLowerCase()} ({reviewCounts[s] ?? 0})</button>
            ))}
          </div>
          <p className="text-xs text-[#5C5C5C]">Only buyers with a delivered order can write a review. Publishing updates the product rating and the seller&apos;s rating.</p>
          {loading ? <p className="text-sm text-[#5C5C5C]">Loading…</p> : reviews.length === 0 ? <p className="text-sm text-[#5C5C5C]">No {reviewStatus.toLowerCase()} reviews.</p> : reviews.map((review, index) => (
            <article key={review.id} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-[#5C5C5C]"><span className="mr-2 tabular-nums text-[#8A8A8A]">#{index + 1}</span><Link href={`/products/${review.product.slug}`} target="_blank" className="text-[#0A0A0A] hover:underline">{review.product.title}</Link> · {review.product.seller ? review.product.seller.businessName || review.product.seller.name : "JEEVA store"}</p>
                  <p className="mt-1 text-[#0A0A0A]" aria-label={`${review.rating} out of 5`}>{stars(review.rating)}</p>
                  {review.title && <p className="mt-1 font-medium">{review.title}</p>}
                  {review.body && <p className="mt-1 whitespace-pre-wrap text-sm text-[#333333]">{review.body}</p>}
                  {(review.photos?.length ?? 0) > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {review.photos!.map((url) => (
                        <a key={url} href={url} target="_blank" rel="noreferrer" className="block h-16 w-16 overflow-hidden border border-[#0A0A0A]/30" title="Open photo">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={url} alt="Review photo" className="h-full w-full object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-[11px] text-[#8A8A8A]">{review.user.name || "Buyer"} · verified purchase · {when(review.createdAt)}</p>
                </div>
                <div className="flex gap-2">
                  {review.status !== "PUBLISHED" && <button type="button" className={primary} disabled={busy === review.id} onClick={() => patch(`/api/admin/reviews/${review.id}`, { action: "publish" }, review.id)}>Publish</button>}
                  {review.status !== "HIDDEN" && <button type="button" className={danger} disabled={busy === review.id} onClick={() => patch(`/api/admin/reviews/${review.id}`, { action: "hide" }, review.id)}>Hide</button>}
                </div>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <section className="space-y-3">
          <div className="flex flex-wrap gap-2 text-xs">
            {(["open", "closed"] as const).map((s) => (
              <button key={s} type="button" onClick={() => setReportStatus(s)} className={`border px-3 py-1.5 ${reportStatus === s ? "border-[#0A0A0A] text-[#0A0A0A]" : "border-black/10 text-[#5C5C5C]"}`}>{s}</button>
            ))}
          </div>
          {loading ? <p className="text-sm text-[#5C5C5C]">Loading…</p> : grouped.length === 0 ? <p className="text-sm text-[#5C5C5C]">No {reportStatus} reports.</p> : grouped.map(({ first, count, reasons }, index) => {
            const key = first.id;
            const isProduct = first.targetType === "PRODUCT";
            return (
              <article key={key} className="border border-[#0A0A0A]/20 bg-[#FFFFFF] p-4">
                <p className="text-[10px] uppercase tracking-[0.16em] text-[#0A0A0A]"><span className="mr-2 tabular-nums text-[#8A8A8A]">#{index + 1}</span>{isProduct ? "Listing" : "Review"} · reported {count} time{count > 1 ? "s" : ""} · {[...reasons].join(", ")}</p>
                {isProduct && first.product && (
                  <p className="mt-1 text-sm"><Link href={`/products/${first.product.slug}`} target="_blank" className="text-[#0A0A0A] hover:underline">{first.product.title}</Link> · {first.product.seller ? first.product.seller.businessName || first.product.seller.name : "JEEVA store"} · {first.product.status.toLowerCase()}</p>
                )}
                {!isProduct && first.review && (
                  <div className="mt-1 text-sm"><p className="text-[#0A0A0A]">{stars(first.review.rating)} <span className="text-[#5C5C5C]">on {first.review.product.title}</span></p>{first.review.body && <p className="mt-1 whitespace-pre-wrap text-[#333333]">{first.review.body}</p>}</div>
                )}
                {first.details && <p className="mt-2 text-xs text-[#5C5C5C]">Buyer note: {first.details}</p>}
                {first.status === "OPEN" ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input className="min-w-[220px] flex-1 border border-[#0A0A0A]/25 bg-[#EFEFEF] px-3 py-1.5 text-xs text-[#0A0A0A] outline-none" placeholder="Note (sent to the seller if a listing is removed)" value={notes[key] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [key]: e.target.value }))} />
                    <button type="button" className={danger} disabled={busy === key} onClick={() => patch(`/api/admin/reports/${first.id}`, { action: "hide", note: notes[key] || null }, key)}>{isProduct ? "Remove listing" : "Hide review"}</button>
                    <button type="button" className={ghost} disabled={busy === key} onClick={() => patch(`/api/admin/reports/${first.id}`, { action: "dismiss", note: notes[key] || null }, key)}>Dismiss</button>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#5C5C5C]">{first.status.toLowerCase()}{first.resolutionNote ? ` · ${first.resolutionNote}` : ""}</p>
                )}
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
