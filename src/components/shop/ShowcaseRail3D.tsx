"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { sizedImage } from "@/lib/media-paths";

/**
 * JEEVA 3D showcase rail.
 *
 * A horizontal, scroll-driven rail rendered with real CSS 3D perspective:
 * the product nearest the centre is the "active" one (largest, frontmost,
 * fully lit); neighbours progressively shrink, rotate away and recede in
 * depth. Driven by native scrolling (touch, trackpad, wheel, keyboard) with a
 * single rAF loop, so there is no layout thrash.
 *
 * Honesty note: cards show product imagery in 3D space; they are not 3D
 * product models. The `modelUrl` slot is reserved for real .glb models once a
 * 3D renderer (three / @react-three/fiber) is added. Test models are vector
 * placeholders, clearly labelled and never purchasable.
 */

export type ShowcaseItem = {
  id: string;
  title: string;
  href: string | null;
  price: string | null;
  image: string | null;
  brandName: string | null;
  /** Continuous motion is reserved for New Arrivals (JEEVA rule). */
  isNewArrival: boolean;
  /** Vector placeholder colour for test models. */
  testColor?: string;
  /** Reserved for real 3D (.glb) models; not rendered yet. */
  modelUrl?: string | null;
};

/** Five clearly labelled test T-shirts: visual testing only, not inventory. */
export const TEST_TSHIRT_MODELS: ShowcaseItem[] = [
  { id: "test-tee-1", title: "Test model · Onyx tee", href: null, price: null, image: null, brandName: "JEEVA test", isNewArrival: true, testColor: "#141414" },
  { id: "test-tee-2", title: "Test model · Ivory tee", href: null, price: null, image: null, brandName: "JEEVA test", isNewArrival: true, testColor: "#EFEFEF" },
  { id: "test-tee-3", title: "Test model · Champagne tee", href: null, price: null, image: null, brandName: "JEEVA test", isNewArrival: true, testColor: "#D9D9D9" },
  { id: "test-tee-4", title: "Test model · Sage tee", href: null, price: null, image: null, brandName: "JEEVA test", isNewArrival: true, testColor: "#8C9A84" },
  { id: "test-tee-5", title: "Test model · Burgundy tee", href: null, price: null, image: null, brandName: "JEEVA test", isNewArrival: true, testColor: "#6B2737" },
];

const money = (value: string | null) =>
  value === null
    ? null
    : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value) || 0);

function TeePlaceholder({ color }: { color: string }) {
  const light = color.toLowerCase() === "#EFEFEF";
  return (
    <svg viewBox="0 0 240 260" role="img" aria-label="Test T-shirt placeholder" className="h-full w-full">
      <defs>
        <linearGradient id={`fold-${color.slice(1)}`} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.18" />
          <stop offset="0.5" stopColor="#fff" stopOpacity="0.08" />
          <stop offset="1" stopColor="#000" stopOpacity="0.22" />
        </linearGradient>
      </defs>
      <path
        d="M78 22 L104 14 Q120 34 136 14 L162 22 L214 58 L194 102 L170 90 L170 238 Q120 248 70 238 L70 90 L46 102 L26 58 Z"
        fill={color}
        stroke={light ? "#D1D1D1" : "none"}
        strokeWidth="1.5"
      />
      <path
        d="M78 22 L104 14 Q120 34 136 14 L162 22 L214 58 L194 102 L170 90 L170 238 Q120 248 70 238 L70 90 L46 102 L26 58 Z"
        fill={`url(#fold-${color.slice(1)})`}
      />
      <path d="M104 14 Q120 34 136 14" fill="none" stroke={light ? "#C6C6C6" : "#000"} strokeOpacity="0.35" strokeWidth="3" />
    </svg>
  );
}

export function ShowcaseRail3D({
  items,
  eyebrow = "In motion",
  title = "The new arrivals edit",
}: {
  items: ShowcaseItem[];
  eyebrow?: string;
  title?: string;
}) {
  const reduce = useReducedMotion();
  const scroller = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const frame = useRef(0);

  const update = useCallback(() => {
    frame.current = 0;
    const el = scroller.current;
    if (!el) return;
    const centre = el.scrollLeft + el.clientWidth / 2;
    let best = 0;
    let bestDistance = Infinity;
    cards.current.forEach((card, index) => {
      if (!card) return;
      const cardCentre = card.offsetLeft + card.offsetWidth / 2;
      // Signed distance in "card widths" from the centre of the viewport.
      const d = (cardCentre - centre) / card.offsetWidth;
      const abs = Math.min(Math.abs(d), 3);
      if (Math.abs(d) < bestDistance) {
        bestDistance = Math.abs(d);
        best = index;
      }
      const inner = card.firstElementChild as HTMLElement | null;
      if (!inner) return;
      if (reduce) {
        inner.style.transform = "none";
        inner.style.opacity = abs < 0.5 ? "1" : "0.85";
        return;
      }
      const scale = 1 - Math.min(abs, 2) * 0.13;
      const rotate = Math.max(-1, Math.min(1, d)) * -22;
      const depth = -Math.min(abs, 2) * 140;
      inner.style.transform = `translateZ(${depth}px) rotateY(${rotate}deg) scale(${scale})`;
      inner.style.opacity = String(1 - Math.min(abs, 2.2) * 0.28);
      inner.style.filter = `brightness(${1 - Math.min(abs, 2) * 0.12})`;
      card.style.zIndex = String(100 - Math.round(abs * 10));
    });
    setActive((current) => (current === best ? current : best));
  }, [reduce]);

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(update);
  }, [update]);

  useEffect(() => {
    update();
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("resize", schedule);
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [update, schedule]);

  const go = (index: number) => {
    const card = cards.current[Math.max(0, Math.min(items.length - 1, index))];
    const el = scroller.current;
    if (!card || !el) return;
    el.scrollTo({ left: card.offsetLeft - (el.clientWidth - card.offsetWidth) / 2, behavior: reduce ? "auto" : "smooth" });
  };

  if (items.length === 0) return null;
  const current = items[active];

  return (
    <section aria-roledescription="carousel" aria-label={title} className="relative overflow-hidden bg-[radial-gradient(ellipse_at_50%_35%,#184235_0%,#0A0A0A_55%,#060606_100%)] py-16 text-ivory sm:py-24">
      <div className="mx-auto max-w-7xl px-5">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-[9px] uppercase tracking-[0.32em] text-gold">{eyebrow}</p>
            <h2 className="mt-3 font-display text-4xl sm:text-5xl">{title}</h2>
          </div>
          <div className="flex gap-2">
            <button type="button" aria-label="Previous product" onClick={() => go(active - 1)} disabled={active === 0} className="h-11 w-11 border border-gold/40 text-gold transition hover:bg-gold/10 disabled:opacity-30">←</button>
            <button type="button" aria-label="Next product" onClick={() => go(active + 1)} disabled={active === items.length - 1} className="h-11 w-11 border border-gold/40 text-gold transition hover:bg-gold/10 disabled:opacity-30">→</button>
          </div>
        </div>
      </div>

      <div
        ref={scroller}
        onScroll={schedule}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") { e.preventDefault(); go(active + 1); }
          if (e.key === "ArrowLeft") { e.preventDefault(); go(active - 1); }
        }}
        className="mt-10 flex snap-x snap-mandatory gap-2 overflow-x-auto px-[calc(50%-130px)] pb-10 pt-6 outline-none [scrollbar-width:none] focus-visible:ring-1 focus-visible:ring-gold/50 sm:gap-6 sm:px-[calc(50%-160px)] [&::-webkit-scrollbar]:hidden"
        style={{ perspective: "1400px", perspectiveOrigin: "50% 45%" }}
      >
        {items.map((item, index) => {
          const isActive = index === active;
          const body = (
            <div
              className="relative h-full w-full transition-[transform,opacity,filter] duration-300 ease-luxe will-change-transform"
              style={{ transformStyle: "preserve-3d" }}
            >
              <div className={`relative aspect-[4/5] overflow-hidden bg-gradient-to-b from-[#EEEEEE] to-[#DDDDDD] shadow-[0_40px_60px_-30px_rgba(0,0,0,0.9)] ${isActive ? "ring-1 ring-gold/60" : ""}`}>
                {item.testColor ? (
                  <div className={`absolute inset-0 flex items-center justify-center p-8 ${item.isNewArrival && isActive && !reduce ? "animate-[jeeva-swing_5.5s_ease-in-out_infinite]" : ""}`} style={{ transformOrigin: "50% 0%" }}>
                    <TeePlaceholder color={item.testColor} />
                  </div>
                ) : item.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={sizedImage(item.image) ?? item.image} alt={item.title} loading={index < 3 ? "eager" : "lazy"} className="absolute inset-0 h-full w-full object-cover" />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center text-xs uppercase tracking-luxe text-onyx/40">JEEVA</div>
                )}
                {item.testColor && (
                  <span className="absolute left-3 top-3 bg-onyx/85 px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-gold">Test model · not for sale</span>
                )}
                {!item.testColor && item.isNewArrival && (
                  <span className="absolute left-3 top-3 bg-white px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-onyx">New</span>
                )}
                {/* Floor reflection for depth */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-black/25 to-transparent" />
              </div>
            </div>
          );
          return (
            <article
              key={item.id}
              ref={(node) => { cards.current[index] = node; }}
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${items.length}: ${item.title}`}
              aria-current={isActive ? "true" : undefined}
              className="relative w-[260px] shrink-0 snap-center sm:w-[320px]"
              style={{ transformStyle: "preserve-3d" }}
            >
              {item.href ? (
                <Link href={item.href} tabIndex={isActive ? 0 : -1} className="block h-full">{body}</Link>
              ) : (
                body
              )}
            </article>
          );
        })}
      </div>

      {current && (
        <div aria-live="polite" className="mx-auto max-w-xl px-5 text-center">
          <p className="text-[10px] uppercase tracking-[0.28em] text-gold/80">{current.brandName ?? "JEEVA"}</p>
          <p className="mt-2 font-display text-2xl">{current.title}</p>
          {current.price ? <p className="mt-2 text-sm text-ivory/70">{money(current.price)}</p> : <p className="mt-2 text-xs text-ivory/50">Visual test only. Not part of inventory.</p>}
          <div className="mt-5 flex justify-center gap-1.5">
            {items.map((item, index) => (
              <button key={item.id} type="button" aria-label={`Show ${item.title}`} onClick={() => go(index)} className={`h-1 transition-all ${index === active ? "w-8 bg-gold" : "w-3 bg-ivory/25 hover:bg-ivory/50"}`} />
            ))}
          </div>
        </div>
      )}
      <style>{`@keyframes jeeva-swing{0%,100%{transform:rotate(-1.6deg)}50%{transform:rotate(1.6deg)}}`}</style>
    </section>
  );
}
