"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { sizedImage } from "@/lib/media-paths";
import ImagePlaceholder from "@/components/shop/ImagePlaceholder";

type Img = { id: string; url: string; alt: string };

/**
 * Product photos: a large image with hover zoom (desktop), thumbnails, and a full-screen gallery
 * (click or tap; ← → keys, swipe, Esc to close).
 */
export default function ProductGallery({ images }: { images: Img[] }) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [full, setFull] = useState(false);
  const touchX = useRef<number | null>(null);
  const count = images.length;
  const go = useCallback((by: number) => setIndex((i) => (i + by + count) % count), [count]);

  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFull(false);
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = overflow; };
  }, [full, go]);

  if (!count) return <div className="aspect-[4/5] overflow-hidden rounded-2xl"><ImagePlaceholder size="large" label="Product photos coming soon" /></div>;
  const current = images[index]!;
  const swipe = {
    onTouchStart: (e: React.TouchEvent) => { touchX.current = e.touches[0]?.clientX ?? null; },
    onTouchEnd: (e: React.TouchEvent) => {
      const start = touchX.current;
      const end = e.changedTouches[0]?.clientX;
      touchX.current = null;
      if (start !== null && end !== undefined && Math.abs(end - start) > 40) go(end < start ? 1 : -1);
    },
  };

  return (
    <div>
      <div className="relative">
        <button
          type="button"
          aria-label="Open full-screen gallery"
          onClick={() => setFull(true)}
          onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }); }}
          onMouseLeave={() => setZoom(null)}
          {...swipe}
          className="group block w-full cursor-zoom-in overflow-hidden rounded-2xl bg-white"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={sizedImage(current.url, 1400) ?? current.url}
            alt={current.alt}
            data-product-main-image=""
            className="aspect-[4/5] max-h-[760px] w-full object-cover transition-transform duration-300 ease-out"
            style={zoom ? { transform: "scale(2)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
          />
        </button>
        {count > 1 && (
          <>
            <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-lg shadow transition hover:bg-white">‹</button>
            <button type="button" aria-label="Next photo" onClick={() => go(1)} className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-lg shadow transition hover:bg-white">›</button>
            <span className="absolute bottom-3 right-3 bg-black/55 px-2.5 py-1 text-[10px] tabular-nums tracking-wider text-white">{index + 1} / {count}</span>
          </>
        )}
        <span className="pointer-events-none absolute bottom-3 left-3 hidden bg-white/85 px-2.5 py-1 text-[9px] uppercase tracking-[0.18em] text-neutral-700 sm:block">Hover to zoom · click to expand</span>
      </div>

      {count > 1 && (
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button key={img.id} type="button" aria-label={`Show photo ${i + 1}`} aria-current={i === index} onClick={() => setIndex(i)}
              className={`h-24 w-20 shrink-0 overflow-hidden border-2 transition ${i === index ? "border-[#9a7b46]" : "border-transparent opacity-70 hover:opacity-100"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sizedImage(img.url) ?? img.url} alt="" loading="lazy" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {full && (
        <div role="dialog" aria-modal="true" aria-label="Product photos" className="fixed inset-0 z-[95] flex flex-col bg-[#0b0a08]/95" {...swipe}>
          <div className="flex items-center justify-between px-5 py-4 text-white">
            <span className="text-[10px] uppercase tracking-[0.24em] text-[#e7c990]">{index + 1} / {count}</span>
            <button type="button" onClick={() => setFull(false)} aria-label="Close gallery" className="text-2xl">✕</button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-4 pb-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={sizedImage(current.url, 2000) ?? current.url} alt={current.alt} className="max-h-full max-w-full object-contain" />
            {count > 1 && (
              <>
                <button type="button" aria-label="Previous photo" onClick={() => go(-1)} className="absolute left-4 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 text-2xl text-white hover:bg-white/10">‹</button>
                <button type="button" aria-label="Next photo" onClick={() => go(1)} className="absolute right-4 top-1/2 flex h-12 w-12 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 text-2xl text-white hover:bg-white/10">›</button>
              </>
            )}
          </div>
          {count > 1 && (
            <div className="flex justify-center gap-2 overflow-x-auto px-4 pb-5">
              {images.map((img, i) => (
                <button key={img.id} type="button" aria-label={`Show photo ${i + 1}`} onClick={() => setIndex(i)} className={`h-16 w-14 shrink-0 overflow-hidden border ${i === index ? "border-[#e7c990]" : "border-white/20 opacity-60"}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={sizedImage(img.url) ?? img.url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
