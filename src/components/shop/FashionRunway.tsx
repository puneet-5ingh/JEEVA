"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export type RunwayProduct = {
  id: string;
  title: string;
  slug: string;
  price: string;
  compareAtPrice: string | null;
  image: string | null;
  brandName: string | null;
  inStock: boolean;
};

const money = (value: string) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value));

export function FashionRunway({ products }: { products: RunwayProduct[] }) {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-runway-step]"));
    if (!nodes.length) return;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (visible) setActiveIndex(Number((visible.target as HTMLElement).dataset.runwayStep));
    }, { rootMargin: "-38% 0px -38% 0px", threshold: [0, 0.15, 0.35, 0.6] });
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [products.length]);

  if (!products.length) return null;
  const active = products[Math.min(activeIndex, products.length - 1)];
  if (!active) return null;

  return (
    <section aria-label="Fashion new arrivals runway" className="fashion-runway relative bg-[#11100e] text-[#f8f5ef]">
      <div className="fashion-runway-stage sticky top-0 z-10 flex min-h-[90svh] items-center overflow-hidden sm:min-h-screen">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(191,157,104,.22),transparent_38%),linear-gradient(110deg,#090909,#201c16_52%,#090909)]" />
        <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-[#c7a875]/40 to-transparent" />
        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-5 px-5 py-10 sm:grid-cols-[.7fr_1.3fr_.7fr] sm:gap-8 sm:px-8">
          <div className="order-2 sm:order-1">
            <p className="text-[9px] uppercase tracking-[.38em] text-[#c8a875]">JEEVA · The runway edit</p>
            <h2 className="mt-4 font-display text-4xl font-light leading-tight sm:text-5xl">New<br className="hidden sm:block" /> Arrivals</h2>
            <p className="mt-4 max-w-xs text-xs leading-6 text-white/55">A moving edit of the latest pieces. Scroll to discover each look.</p>
            <p className="mt-7 text-[10px] uppercase tracking-[.22em] text-[#c8a875]">{String(activeIndex + 1).padStart(2, "0")} <span className="text-white/35">/ {String(products.length).padStart(2, "0")}</span></p>
            <div className="mt-3 h-px w-28 bg-white/15"><div className="h-px bg-[#c8a875] transition-all duration-500" style={{ width: ((activeIndex + 1) / products.length * 100) + "%" }} /></div>
          </div>
          <div key={active.id} className="runway-product-enter order-1 mx-auto flex w-full max-w-[390px] flex-col items-center sm:order-2">
            <div className="relative w-full overflow-hidden border border-[#c8a875]/30 bg-[#24211d] shadow-[0_25px_90px_rgba(0,0,0,.45)]">
              <div className="h-[42svh] w-full sm:h-[62svh]">
                {active.image ? <img src={active.image} alt={active.title} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center font-display text-7xl text-[#c8a875]">J.</div>}
              </div>
              <span className="absolute left-3 top-3 bg-[#c8a875] px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[.18em] text-[#11100e]">New arrival</span>
              <span className="absolute bottom-3 right-3 border border-white/35 bg-black/45 px-3 py-1.5 text-[8px] uppercase tracking-[.2em] text-white">Runway {String(activeIndex + 1).padStart(2, "0")}</span>
            </div>
            <p className="mt-4 text-center text-[9px] uppercase tracking-[.28em] text-[#c8a875]">{active.brandName || "JEEVA"}</p>
            <h3 className="mt-1 text-center font-display text-xl font-light sm:text-2xl">{active.title}</h3>
            <div className="mt-2 flex items-center gap-3 text-xs"><span>{money(active.price)}</span>{active.compareAtPrice && Number(active.compareAtPrice) > Number(active.price) && <span className="text-white/40 line-through">{money(active.compareAtPrice)}</span>}</div>
            <Link href={`/products/${active.slug}`} className="mt-4 border-b border-[#c8a875] pb-1 text-[9px] uppercase tracking-[.22em] text-[#e2c99f] hover:text-white">Discover this look ↗</Link>
          </div>
          <div className="order-3 hidden text-right sm:block">
            <p className="text-[9px] uppercase tracking-[.3em] text-white/40">Now presenting</p>
            <p className="mt-3 font-display text-2xl font-light">{active.inStock ? "Available now" : "Coming back soon"}</p>
            <p className="mt-2 text-[10px] uppercase tracking-[.16em] text-white/45">Scroll to change the look</p>
            <div className="mt-8 flex justify-end gap-1.5">{products.map((product, index) => <span key={product.id} className={`h-1 w-4 transition-colors ${index === activeIndex ? "bg-[#c8a875]" : "bg-white/20"}`} />)}</div>
          </div>
        </div>
        <div className="pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 text-[8px] uppercase tracking-[.32em] text-white/35">Scroll to explore ↓</div>
      </div>
      <div className="fashion-runway-track relative z-0 -mt-[90svh] sm:-mt-[100svh]">
        {products.map((product, index) => <div key={product.id} data-runway-step={index} className="h-[90svh] sm:h-screen" aria-hidden="true" />)}
      </div>
    </section>
  );
}
