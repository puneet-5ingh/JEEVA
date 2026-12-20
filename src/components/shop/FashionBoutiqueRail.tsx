"use client";

import { useRef, useState, type ReactNode, type DragEvent as ReactDragEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import type { RunwayProduct } from "@/components/shop/FashionRunway";

export type BoutiqueRailSettings = {
  enabled: boolean;
  title: string;
  eyebrow: string;
  description: string;
  productIds: string[];
  useAllProducts: boolean;
};

const inr = (value: string) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
}).format(Number(value) || 0);

// Brass hanger: the hook loops over the rail and the shoulder bar rests inside the garment's neckline.
function RailHanger() {
  return (
    <div aria-hidden="true" className="relative z-10 -mb-2 w-full">
      <svg viewBox="0 0 240 66" className="block h-16 w-full overflow-visible drop-shadow-[0_6px_6px_rgba(0,0,0,.45)]">
        <defs>
          <linearGradient id="boutique-gold" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#f8ebcb"/>
            <stop offset=".45" stopColor="#c09a62"/>
            <stop offset="1" stopColor="#5e4628"/>
          </linearGradient>
        </defs>
        <path d="M120 4c-7 0-10.5 7.5-5.5 12 3.2 2.9 5.5 4.6 5.5 9" fill="none" stroke="url(#boutique-gold)" strokeWidth="3.6" strokeLinecap="round"/>
        <path d="M120 22 16 50c-6 1.6-6 9 1 9.6h206c7-.6 7-8 1-9.6L120 22Z" fill="url(#boutique-gold)" stroke="#5e4628" strokeWidth=".6" strokeLinejoin="round"/>
      </svg>
    </div>
  );
}

// One garment on the rail. Tap the front to flip it and reveal its details on the back.
function RailItem({ product, index, reduce, flipped, onFlip, onUnflip }: { product: RunwayProduct; index: number; reduce: boolean; flipped: boolean; onFlip: () => void; onUnflip: () => void }) {
  const flipTransition = reduce ? { duration: 0 } : { duration: 0.95, ease: [0.22, 1, 0.36, 1] as [number, number, number, number] };

  return (
    <article className="w-[68vw] max-w-[280px] shrink-0 snap-center sm:w-[250px]">
      <Link href={`/products/${product.slug}`} tabIndex={-1} aria-hidden="true" className="block">
        <RailHanger />
      </Link>
      <div className="relative aspect-[3/4]" style={{ perspective: 1400 }}>
        <motion.div
          className="absolute inset-0"
          style={{ transformStyle: "preserve-3d" }}
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={flipTransition}
        >
          {/* Front: the garment */}
          <Link
            href={`/products/${product.slug}`}
            aria-label={`View ${product.title}`}
            className="group absolute inset-0 cursor-pointer overflow-hidden rounded-t-[26px] border border-[#c8a875]/35 bg-[#211d18] shadow-[0_28px_60px_rgba(0,0,0,.55)] transition-[transform,box-shadow,border-color] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-2 hover:border-[#c8a875]/70 hover:shadow-[0_40px_80px_rgba(200,168,117,.22)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#c8a875]"
            style={{ backfaceVisibility: "hidden" }}
          >
            {product.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={product.image} alt={product.title} draggable={false} loading={index < 2 ? "eager" : "lazy"} className="h-full w-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.07]" />
            ) : (
              <div className="flex h-full items-center justify-center font-serif text-6xl text-[#c8a875]/70">J.</div>
            )}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/15 via-transparent to-black/50" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/70 via-black/25 to-transparent" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-[1400ms] ease-out group-hover:translate-x-full" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-2 border border-[#c8a875]/25 transition-colors duration-700 group-hover:border-[#c8a875]/60" />
            <span className="absolute left-3 top-3 bg-[#c8a875] px-2.5 py-1 text-[8px] font-semibold uppercase tracking-[.18em] text-[#11100e]">New arrival</span>
            <span className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap border border-white/30 bg-black/55 px-3 py-1.5 text-[8px] uppercase tracking-[.22em] text-white/90">View piece</span>
          </Link>

          {/* Back: details */}
          <div
            className="absolute inset-0 flex cursor-pointer flex-col justify-between overflow-hidden rounded-t-[26px] border border-[#c8a875]/55 bg-gradient-to-b from-[#1f1b16] via-[#12100d] to-[#080706] p-6 text-center shadow-[0_28px_60px_rgba(0,0,0,.6)]"
            style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}
            aria-hidden={!flipped}
            onClick={onUnflip}
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-2 border border-[#c8a875]/20" />
            <div className="relative">
              <p className="text-[9px] uppercase tracking-[.32em] text-[#c8a875]">{product.brandName || "JEEVA"}</p>
              <h3 className="mt-4 font-serif text-2xl font-light leading-tight text-[#f4ecdc]">{product.title}</h3>
              <div className="mx-auto my-5 h-px w-12 bg-[#c8a875]/60" />
              <p className="text-lg text-[#e8d4a8]">{inr(product.price)}</p>
              {product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) && (
                <p className="mt-1 text-xs text-white/40 line-through">{inr(product.compareAtPrice)}</p>
              )}
              <p className="mt-4 text-[9px] uppercase tracking-[.2em] text-white/55">{product.inStock ? "Available now" : "Currently unavailable"}</p>
            </div>
            <div className="relative space-y-4">
              <Link
                href={`/products/${product.slug}`}
                tabIndex={flipped ? 0 : -1}
                className="block border border-[#c8a875] py-3 text-[9px] uppercase tracking-[.26em] text-[#e8d4a8] transition-colors duration-300 hover:bg-[#c8a875] hover:text-[#11100e]"
              >
                View piece
              </Link>
              <button
                type="button"
                tabIndex={flipped ? 0 : -1}
                onClick={onUnflip}
                className="text-[8px] uppercase tracking-[.22em] text-white/50 transition-colors hover:text-[#e8d4a8]"
              >
                ← Back to the look
              </button>
            </div>
          </div>
        </motion.div>
      </div>
      <Link href={`/products/${product.slug}`} tabIndex={-1} aria-hidden="true" className="block px-1 pt-4 text-center">
        <p className="text-[9px] uppercase tracking-[.24em] text-[#c8a875]">{product.brandName || "JEEVA"}</p>
        <h3 className="mt-2 line-clamp-2 text-sm text-[#f4ecdc]">{product.title}</h3>
        <p className="mt-2 text-xs text-[#e8d4a8]">{inr(product.price)}</p>
      </Link>
    </article>
  );
}

// Scrollable rail. Mouse drag, touch swipe and the scrollbar all slide the garments along a brass bar.
function RailTrack({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, startX: 0, startScroll: 0, moved: false });
  const [dragging, setDragging] = useState(false);

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || !ref.current) return;
    // Snapping fights manual scrolling, so switch it off while the mouse is held down.
    ref.current.style.scrollSnapType = "none";
    ref.current.style.scrollBehavior = "auto";
    // No pointer capture here: capturing on mousedown made the browser send the click to this container instead of the product link.
    drag.current = { active: true, startX: event.clientX, startScroll: ref.current.scrollLeft, moved: false };
    setDragging(true);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.active || !ref.current) return;
    const dx = event.clientX - d.startX;
    if (Math.abs(dx) > 5) d.moved = true;
    ref.current.scrollLeft = d.startScroll - dx;
  };
  const endDrag = () => {
    if (!drag.current.active) return;
    drag.current.active = false;
    if (ref.current) ref.current.style.scrollSnapType = "";
    setDragging(false);
  };
  // Stops the browser from dragging the photo itself, which cancels the rail drag.
  const onDragStart = (event: ReactDragEvent<HTMLDivElement>) => event.preventDefault();
  // A drag should slide the rail, not flip the garment underneath the pointer.
  const onClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (drag.current.moved) {
      event.preventDefault();
      event.stopPropagation();
      drag.current.moved = false;
    }
  };

  return (
    <div
      ref={ref}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
      onPointerCancel={endDrag}
      onClickCapture={onClickCapture}
      onDragStart={onDragStart}
      className={`select-none touch-pan-x overflow-x-auto overscroll-x-contain [scrollbar-color:#8c7048_#171512] [scrollbar-width:thin] ${dragging ? "cursor-grabbing" : "cursor-grab snap-x snap-mandatory"}`}
    >
      <div className="relative flex w-max gap-5 px-2 pb-8 pt-5 sm:gap-8 sm:px-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 top-[18px] z-0 h-2.5 rounded-full bg-gradient-to-b from-[#f6e7c4] via-[#b8925a] to-[#5e4628] shadow-[0_6px_18px_rgba(200,168,117,.35)]"
        />
        {children}
      </div>
    </div>
  );
}

export function FashionBoutiqueRail({
  products,
  settings,
}: {
  products: RunwayProduct[];
  settings: BoutiqueRailSettings;
}) {
  const reduce = useReducedMotion();
  // Only one garment can be flipped at a time: opening another one flips the previous back.
  const [flippedId, setFlippedId] = useState<string | null>(null);
  if (!settings.enabled || !products.length) return null;
  const curated = settings.useAllProducts
    ? products
    : settings.productIds.map((id) => products.find((product) => product.id === id)).filter((p): p is RunwayProduct => Boolean(p));
  const visible = curated;
  if (!visible.length) return null;

  return (
    <section aria-label="JEEVA boutique rail new arrivals" className="overflow-hidden bg-[#0d0c0b] py-10 text-[#f4ecdc] sm:py-14">
      <div className="mx-auto max-w-7xl px-5 text-center">
        <p className="text-[8px] uppercase tracking-[.5em] text-[#c8a875]/90">{settings.eyebrow || "JEEVA · The boutique edit"}</p>
        <h2 className="mt-3 font-serif text-2xl font-light tracking-wide sm:text-3xl">{settings.title || "New Arrivals"}</h2>
        {settings.description && <p className="mx-auto mt-3 max-w-xs text-[10px] leading-5 tracking-wide text-white/45">{settings.description}</p>}
      </div>

      <div className="relative mx-auto mt-8 max-w-[1600px] px-5 sm:mt-10">
        <RailTrack>
          {visible.map((product, index) => (
            <RailItem
              key={product.id}
              product={product}
              index={index}
              reduce={Boolean(reduce)}
              flipped={flippedId === product.id}
              onFlip={() => setFlippedId(product.id)}
              onUnflip={() => setFlippedId(null)}
            />
          ))}
        </RailTrack>
        <p className="mt-2 text-center text-[8px] uppercase tracking-[.3em] text-white/35">Slide the rail · Tap a piece to see its details</p>
      </div>
    </section>
  );
}
