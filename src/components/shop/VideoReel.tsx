"use client";

import { useEffect, useRef, useState } from "react";

/**
 * "See it in action": short vertical product videos in a row. Each plays muted and looping while it is
 * on screen and pauses when it is not; tapping one turns its sound on or off.
 */
export default function VideoReel({ title, urls, productTitle }: { title: string; urls: string[]; productTitle: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [unmuted, setUnmuted] = useState<number | null>(null);

  useEffect(() => {
    const root = track.current;
    if (!root) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const videos = [...root.querySelectorAll("video")];
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const video = entry.target as HTMLVideoElement;
        if (entry.isIntersecting && !reduce) void video.play().catch(() => undefined);
        else video.pause();
      }
    }, { threshold: 0.6 });
    videos.forEach((video) => observer.observe(video));
    return () => observer.disconnect();
  }, [urls]);

  const scroll = (direction: number) => track.current?.scrollBy({ left: direction * 280, behavior: "smooth" });

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex items-end justify-between gap-4">
        <h3 className="font-serif text-3xl sm:text-4xl">{title}</h3>
        {urls.length > 2 && (
          <div className="hidden gap-2 sm:flex">
            <button type="button" aria-label="Previous video" onClick={() => scroll(-1)} className="grid h-10 w-10 place-items-center rounded-full border border-neutral-300 transition hover:border-neutral-900">←</button>
            <button type="button" aria-label="Next video" onClick={() => scroll(1)} className="grid h-10 w-10 place-items-center rounded-full border border-neutral-300 transition hover:border-neutral-900">→</button>
          </div>
        )}
      </div>
      <div ref={track} className="flex snap-x gap-4 overflow-x-auto pb-3 [scrollbar-width:thin]">
        {urls.map((url, index) => (
          <button
            key={url + index}
            type="button"
            onClick={() => setUnmuted((current) => (current === index ? null : index))}
            aria-label={unmuted === index ? `Mute video ${index + 1}` : `Play video ${index + 1} with sound`}
            className="group relative aspect-[9/16] w-52 shrink-0 snap-start overflow-hidden rounded-2xl bg-neutral-900 sm:w-60"
          >
            <video src={url} muted={unmuted !== index} loop playsInline preload="metadata" className="h-full w-full object-cover" aria-label={`${productTitle} video ${index + 1}`} />
            <span aria-hidden="true" className="absolute bottom-3 right-3 grid h-8 w-8 place-items-center rounded-full bg-black/55 text-xs text-white backdrop-blur">{unmuted === index ? "🔊" : "🔇"}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
