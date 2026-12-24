"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import ReportButton from "@/components/shop/ReportButton";
import { cachedJson } from "@/lib/client-cache";
import { sizedImage } from "@/lib/media-paths";

type Review = { id: string; rating: number; title: string | null; body: string; photos: string[]; verifiedPurchase: boolean; customerName: string; createdAt: string };
type Summary = { count: number; average: number; distribution: Record<string, number> };

const MAX_PHOTOS = 4;
const Stars = ({ value, className = "" }: { value: number; className?: string }) => (
  <span className={`tracking-[0.12em] text-[#7E7E7E] ${className}`} aria-label={`${value} out of 5 stars`}>
    {"★".repeat(Math.round(value))}<span className="text-neutral-300">{"★".repeat(5 - Math.round(value))}</span>
  </span>
);
const date = (iso: string) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

export function ProductReviews({ productId }: { productId: string }) {
  const router = useRouter();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [summary, setSummary] = useState<Summary>({ count: 0, average: 0, distribution: {} });
  const [filter, setFilter] = useState<"all" | "photos" | number>("all");
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    cachedJson<{ reviews?: Review[]; summary?: Summary }>(`/api/products/${productId}/reviews`)
      .then((d) => { if (active) { setReviews(d.reviews || []); if (d.summary) setSummary(d.summary); } })
      .catch(() => undefined);
    return () => { active = false; };
  }, [productId]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setLightbox(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox]);

  const shown = useMemo(() => reviews.filter((r) => (filter === "all" ? true : filter === "photos" ? r.photos?.length > 0 : r.rating === filter)), [reviews, filter]);
  const allPhotos = useMemo(() => reviews.flatMap((r) => r.photos ?? []).slice(0, 12), [reviews]);

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setMessage("");
    setUploading(true);
    try {
      for (const file of Array.from(files).slice(0, MAX_PHOTOS - photos.length)) {
        const data = new FormData();
        data.append("file", file);
        const response = await fetch("/api/customer/review-photos", { method: "POST", body: data });
        const result = await response.json().catch(() => ({}));
        if (response.status === 401) { router.push("/account/login"); return; }
        if (!response.ok || !result.url) throw new Error(result.error || "Photo upload failed.");
        setPhotos((current) => [...current, result.url].slice(0, MAX_PHOTOS));
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Photo upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const r = await fetch(`/api/products/${productId}/reviews`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ rating, title, body, photos }) });
      const d = await r.json();
      if (r.status === 401) { router.push("/account/login"); return; }
      if (!r.ok) throw new Error(d.error || "Unable to submit review.");
      setMessage(d.message || "Review submitted for moderation.");
      setTitle("");
      setBody("");
      setPhotos([]);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to submit review.");
    } finally {
      setBusy(false);
    }
  }

  const chip = (active: boolean) => `border px-3 py-1.5 text-[10px] uppercase tracking-[0.14em] transition ${active ? "border-[#0A0A0A] bg-[#0A0A0A] text-white" : "border-neutral-300 text-neutral-600 hover:border-neutral-500"}`;

  return (
    <section className="mt-16 border-t border-neutral-200 pt-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] uppercase tracking-[.24em] text-[#7E7E7E]">Customer feedback</p>
          <h2 className="mt-2 font-serif text-3xl">Reviews & ratings</h2>
        </div>
        <p className="text-xs text-neutral-500">{summary.count} published review{summary.count === 1 ? "" : "s"}</p>
      </div>

      <div className="mt-7 grid gap-10 lg:grid-cols-[300px_1fr_320px]">
        {/* Summary and breakdown */}
        <div className="h-fit border border-neutral-200 bg-white p-6">
          <p className="font-serif text-5xl">{summary.count ? summary.average.toFixed(1) : "—"}</p>
          <Stars value={summary.average} className="mt-2 block text-lg" />
          <p className="mt-1 text-xs text-neutral-500">Based on {summary.count} verified review{summary.count === 1 ? "" : "s"}</p>
          <div className="mt-5 space-y-2">
            {[5, 4, 3, 2, 1].map((star) => {
              const n = summary.distribution[String(star)] ?? 0;
              const pct = summary.count ? Math.round((n / summary.count) * 100) : 0;
              return (
                <button key={star} type="button" onClick={() => setFilter(filter === star ? "all" : star)} className={`flex w-full items-center gap-3 text-xs ${filter === star ? "font-semibold" : ""}`} aria-pressed={filter === star}>
                  <span className="w-6 shrink-0 text-left">{star}★</span>
                  <span className="h-1.5 flex-1 overflow-hidden bg-neutral-100"><span className="block h-full bg-[#9D9D9D]" style={{ width: `${pct}%` }} /></span>
                  <span className="w-9 shrink-0 text-right tabular-nums text-neutral-500">{pct}%</span>
                </button>
              );
            })}
          </div>
          {allPhotos.length > 0 && (
            <div className="mt-6">
              <p className="text-[10px] uppercase tracking-[0.18em] text-neutral-500">Customer photos</p>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {allPhotos.map((url) => (
                  <button key={url} type="button" onClick={() => setLightbox(url)} className="aspect-square overflow-hidden bg-neutral-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={sizedImage(url) ?? url} alt="Customer photo" loading="lazy" className="h-full w-full object-cover transition hover:scale-105" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Reviews */}
        <div>
          <div className="mb-4 flex flex-wrap gap-2">
            <button type="button" className={chip(filter === "all")} onClick={() => setFilter("all")}>All</button>
            <button type="button" className={chip(filter === "photos")} onClick={() => setFilter("photos")}>With photos</button>
            {typeof filter === "number" && <button type="button" className={chip(true)} onClick={() => setFilter("all")}>{filter}★ only ✕</button>}
          </div>
          <div className="space-y-4">
            {shown.length ? shown.map((r) => (
              <article key={r.id} className="border-b border-neutral-200 pb-5">
                <div className="flex flex-wrap items-center gap-3">
                  <Stars value={r.rating} className="text-sm" />
                  <strong className="text-sm">{r.customerName}</strong>
                  {r.verifiedPurchase && <span className="inline-flex items-center gap-1 border border-emerald-700/30 bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-emerald-800">✓ Verified buyer</span>}
                  <span className="text-[11px] text-neutral-400">{date(r.createdAt)}</span>
                </div>
                {r.title && <h3 className="mt-2 text-sm font-semibold">{r.title}</h3>}
                <p className="mt-2 whitespace-pre-line text-sm leading-6 text-neutral-600">{r.body}</p>
                {r.photos?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {r.photos.map((url) => (
                      <button key={url} type="button" onClick={() => setLightbox(url)} className="h-20 w-20 overflow-hidden border border-neutral-200 bg-neutral-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={sizedImage(url) ?? url} alt="Photo from this review" loading="lazy" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-2"><ReportButton targetType="REVIEW" targetId={r.id} label="Report review" /></div>
              </article>
            )) : <p className="text-sm text-neutral-500">{reviews.length ? "No reviews match this filter." : "No published reviews yet. Purchased this item? Share your experience."}</p>}
          </div>
        </div>

        {/* Write a review */}
        <form onSubmit={submit} className="h-fit border border-neutral-200 bg-white p-5">
          <h3 className="font-serif text-xl">Write a review</h3>
          <p className="mt-2 text-xs leading-5 text-neutral-500">Reviews are accepted from customers with a delivered purchase and published after moderation.</p>
          <fieldset className="mt-4">
            <legend className="text-xs">Your rating</legend>
            <div className="mt-2 flex gap-1" role="radiogroup">
              {[1, 2, 3, 4, 5].map((star) => (
                <button key={star} type="button" role="radio" aria-checked={rating === star} aria-label={`${star} star${star > 1 ? "s" : ""}`} onClick={() => setRating(star)} className={`text-2xl transition ${star <= rating ? "text-[#7E7E7E]" : "text-neutral-300 hover:text-[#B7B7B7]"}`}>★</button>
              ))}
            </div>
          </fieldset>
          <label className="mt-4 block text-xs">Review title (optional)<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} className="mt-2 w-full border border-neutral-200 p-3" /></label>
          <label className="mt-4 block text-xs">Your experience<textarea required minLength={10} maxLength={2000} rows={5} value={body} onChange={(e) => setBody(e.target.value)} className="mt-2 w-full border border-neutral-200 p-3" /></label>
          <div className="mt-4">
            <p className="text-xs">Photos (optional, up to {MAX_PHOTOS})</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {photos.map((url) => (
                <div key={url} className="relative h-16 w-16 border border-neutral-200">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sizedImage(url) ?? url} alt="Your photo" className="h-full w-full object-cover" />
                  <button type="button" aria-label="Remove photo" onClick={() => setPhotos((p) => p.filter((x) => x !== url))} className="absolute -right-2 -top-2 h-5 w-5 rounded-full bg-black text-[10px] text-white">✕</button>
                </div>
              ))}
              {photos.length < MAX_PHOTOS && (
                <label className={`flex h-16 w-16 cursor-pointer items-center justify-center border border-dashed border-[#9D9D9D] text-center text-[9px] uppercase tracking-wider text-[#6E6E6E] ${uploading ? "pointer-events-none opacity-50" : ""}`}>
                  {uploading ? "…" : "+ Photo"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => { void addPhotos(e.target.files); e.target.value = ""; }} />
                </label>
              )}
            </div>
          </div>
          {message && <p role="status" className="mt-3 text-xs text-[#636363]">{message}</p>}
          <button disabled={busy || uploading} className="mt-4 w-full rounded-full bg-onyx px-5 py-3 text-[10px] uppercase tracking-widest text-white disabled:opacity-50">{busy ? "Submitting…" : "Submit review"}</button>
        </form>
      </div>

      {lightbox && (
        <div role="dialog" aria-modal="true" aria-label="Review photo" className="fixed inset-0 z-[90] flex items-center justify-center bg-black/85 p-6" onClick={() => setLightbox(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightbox} alt="Review photo, enlarged" className="max-h-full max-w-full object-contain" />
          <button type="button" className="absolute right-5 top-5 text-2xl text-white" aria-label="Close">✕</button>
        </div>
      )}
    </section>
  );
}
