"use client";

import { useCallback, useRef, useState } from "react";

/** Drag (mouse, touch or keyboard) to compare a "before" and "after" photo. */
export default function BeforeAfterSlider({ beforeUrl, afterUrl, beforeLabel, afterLabel, alt }: {
  beforeUrl: string; afterUrl: string; beforeLabel: string; afterLabel: string; alt: string;
}) {
  const [pos, setPos] = useState(50);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const moveTo = useCallback((clientX: number) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    setPos(Math.min(100, Math.max(0, ((clientX - box.left) / box.width) * 100)));
  }, []);

  return (
    <div
      ref={boxRef}
      className="relative aspect-[4/3] w-full touch-pan-y select-none overflow-hidden bg-[#eeeae2] sm:aspect-[16/9]"
      onPointerDown={(event) => { dragging.current = true; event.currentTarget.setPointerCapture(event.pointerId); moveTo(event.clientX); }}
      onPointerMove={(event) => { if (dragging.current) moveTo(event.clientX); }}
      onPointerUp={() => { dragging.current = false; }}
      onPointerCancel={() => { dragging.current = false; }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={afterUrl} alt={`${alt} — ${afterLabel}`} className="absolute inset-0 h-full w-full object-cover" draggable={false} loading="lazy" />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={beforeUrl} alt={`${alt} — ${beforeLabel}`} className="h-full w-full object-cover" draggable={false} loading="lazy" />
      </div>
      <span className="absolute left-3 top-3 bg-black/60 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-white">{beforeLabel}</span>
      <span className="absolute right-3 top-3 bg-[#9a7b46]/90 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.2em] text-white">{afterLabel}</span>
      <div className="pointer-events-none absolute inset-y-0 w-px bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.15)]" style={{ left: `${pos}%` }} />
      <button
        type="button"
        role="slider"
        aria-label={`Compare ${beforeLabel} and ${afterLabel}`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pos)}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") setPos((p) => Math.max(0, p - 5));
          if (event.key === "ArrowRight") setPos((p) => Math.min(100, p + 5));
        }}
        className="absolute top-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize items-center justify-center rounded-full border border-white/80 bg-white/90 text-[#171512] shadow-lg outline-none focus-visible:ring-2 focus-visible:ring-[#9a7b46]"
        style={{ left: `${pos}%` }}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="m9 6-6 6 6 6M15 6l6 6-6 6" /></svg>
      </button>
    </div>
  );
}
