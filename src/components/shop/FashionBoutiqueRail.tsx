"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import type { RunwayProduct } from "@/components/shop/FashionRunway";

export type BoutiqueRailSettings = {
  enabled: boolean;
  title: string;
  eyebrow: string;
  description: string;
  productIds: string[];
  autoplay: boolean;
  speed: number;
};

const inr = (value: string) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0,
}).format(Number(value) || 0);

function RailHanger({ index, reduce }: { index: number; reduce: boolean }) {
  return (
    <motion.div
      aria-hidden="true"
      className="relative z-10 mx-auto h-14 w-24"
      animate={reduce ? undefined : { rotate: [index % 2 ? 2 : -2, index % 2 ? -2 : 2, index % 2 ? 2 : -2] }}
      transition={reduce ? undefined : { duration: 4.5 + (index % 3), repeat: Infinity, ease: "easeInOut" }}
      style={{ transformOrigin: "50% 0%" }}
    >
      <svg viewBox="0 0 120 70" className="h-full w-full">
        <defs><linearGradient id="boutique-gold" x1="0" x2="1"><stop stopColor="#766044"/><stop offset=".48" stopColor="#f2dfb8"/><stop offset="1" stopColor="#8a704a"/></linearGradient></defs>
        <path d="M60 5c-10 0-13 13-4 18 3 2 4 4 4 8M60 31 8 62q-5 4 2 5h100q7-1 2-5L60 31Z" fill="none" stroke="url(#boutique-gold)" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
    </motion.div>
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
  if (!settings.enabled || !products.length) return null;
  const curated = settings.productIds.length
    ? settings.productIds.map((id) => products.find((product) => product.id === id)).filter((p): p is RunwayProduct => Boolean(p))
    : products;
  const visible = curated.length ? curated : products;

  return (
    <section aria-label="JEEVA boutique rail new arrivals" className="overflow-hidden bg-[#0d0c0b] py-16 text-[#f4ecdc] sm:py-24">
      <div className="mx-auto max-w-7xl px-5 text-center">
        <p className="text-[9px] uppercase tracking-[.4em] text-[#c8a875]">{settings.eyebrow || "JEEVA · The boutique edit"}</p>
        <h2 className="mt-4 font-serif text-4xl font-light sm:text-6xl">{settings.title || "New Arrivals"}</h2>
        {settings.description && <p className="mx-auto mt-4 max-w-xl text-xs leading-6 text-white/55">{settings.description}</p>}
      </div>

      <div className="relative mx-auto mt-12 max-w-[1600px] px-5 sm:mt-16">
        <div aria-hidden="true" className="absolute left-0 right-0 top-4 z-0 h-[3px] bg-gradient-to-r from-transparent via-[#c8a875] to-transparent shadow-[0_0_18px_rgba(200,168,117,.45)]" />
        <div className="flex snap-x snap-mandatory gap-5 overflow-x-auto px-2 pb-8 pt-5 [scrollbar-color:#8c7048_#171512] [scrollbar-width:thin] sm:gap-8 sm:px-8">
          {visible.map((product, index) => (
            <article key={product.id} className="w-[72vw] max-w-[300px] shrink-0 snap-center sm:w-[260px]">
              <RailHanger index={index} reduce={Boolean(reduce)} />
              <Link href={`/products/${product.slug}`} className="group block">
                <motion.div
                  whileHover={reduce ? undefined : { y: -7, scale: 1.015 }}
                  transition={{ type: "spring", stiffness: 180, damping: 20 }}
                  className="relative aspect-[3/4] overflow-hidden border border-[#c8a875]/25 bg-[#211d18] shadow-[0_24px_55px_rgba(0,0,0,.5)]"
                >
                  {product.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.image} alt={product.title} loading={index < 2 ? "eager" : "lazy"} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"/>
                  ) : <div className="flex h-full items-center justify-center font-serif text-6xl text-[#c8a875]/70">J.</div>}
                  <span className="absolute left-3 top-3 bg-[#c8a875] px-2.5 py-1 text-[8px] font-semibold uppercase tracking-[.18em] text-[#11100e]">New arrival</span>
                </motion.div>
              </Link>
              <div className="px-1 pt-4 text-center">
                <p className="text-[9px] uppercase tracking-[.24em] text-[#c8a875]">{product.brandName || "JEEVA"}</p>
                <h3 className="mt-2 line-clamp-2 text-sm text-[#f4ecdc]">{product.title}</h3>
                <p className="mt-2 text-xs text-[#e8d4a8]">{inr(product.price)}</p>
                <p className="mt-1 text-[8px] uppercase tracking-[.16em] text-white/40">{product.inStock ? "Available now" : "Currently unavailable"}</p>
              </div>
            </article>
          ))}
        </div>
        <p className="mt-2 text-center text-[8px] uppercase tracking-[.3em] text-white/35">Slide to explore the collection</p>
      </div>
    </section>
  );
}
