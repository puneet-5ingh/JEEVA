"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import type { ReactNode } from "react";
import { sizedImage } from "@/lib/media-paths";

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

const money = (value: string) => {
  const amount = Number(value);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
};

function Hanger({ reduce }: { reduce: boolean }) {
  const gradientId = useId().replace(/:/g, "");
  return (
    <motion.svg
      viewBox="0 0 180 92"
      role="img"
      aria-label="Champagne gold clothing hanger"
      className="relative z-10 mx-auto -mb-2 h-16 w-36 overflow-visible sm:h-[76px] sm:w-44"
      animate={reduce ? undefined : { rotate: [-1.8, 1.8, -1.8] }}
      transition={reduce ? undefined : { duration: 5.5, ease: "easeInOut", repeat: Infinity }}
      style={{ transformOrigin: "50% 8%" }}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#656259" />
          <stop offset="38%" stopColor="#E6E3DA" />
          <stop offset="68%" stopColor="#9A978E" />
          <stop offset="100%" stopColor="#5D5A51" />
        </linearGradient>
      </defs>
      <path
        d="M90 8c-10 0-14 13-5 19 3 2 6 3 5 8"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M90 35 17 77Q12 81 20 82h140q8-1 3-5L90 35Z"
        fill="none"
        stroke={`url(#${gradientId})`}
        strokeWidth="4.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path d="M24 78h132" stroke="#E6E3DA" strokeOpacity=".3" strokeWidth="1" />
    </motion.svg>
  );
}

function RunwayStep({
  product,
  index,
  total,
  progress,
  active,
  reduce,
  eyebrow,
}: {
  product: RunwayProduct;
  index: number;
  total: number;
  progress: MotionValue<number>;
  active: boolean;
  reduce: boolean;
  eyebrow?: string;
}) {
  const start = index / total;
  const end = (index + 1) / total;
  const opacity = useTransform(
    progress,
    [start - 0.04, start + 0.02, end - 0.02, end + 0.04],
    [index === 0 ? 1 : 0, 1, 1, index === total - 1 ? 1 : 0],
  );
  const rawY = useTransform(progress, [start, end], [42, -42]);
  const y = useSpring(rawY, { stiffness: 85, damping: 24, mass: 0.7 });
  const sold = !product.inStock;
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const rotX = useSpring(tiltX, { stiffness: 160, damping: 18 });
  const rotY = useSpring(tiltY, { stiffness: 160, damping: 18 });
  const handleTilt = (event: { currentTarget: HTMLDivElement; clientX: number; clientY: number }) => {
    if (reduce) return;
    const rect = event.currentTarget.getBoundingClientRect();
    tiltX.set(((event.clientY - rect.top) / rect.height - 0.5) * -10);
    tiltY.set(((event.clientX - rect.left) / rect.width - 0.5) * 12);
  };
  const resetTilt = () => {
    tiltX.set(0);
    tiltY.set(0);
  };

  return (
    <motion.div
      aria-hidden={!active}
      style={reduce ? { opacity: active ? 1 : 0 } : { opacity, y }}
      className="pointer-events-none absolute inset-0 flex items-center justify-center px-4 py-10"
    >
      <div className="pointer-events-auto grid w-full max-w-6xl items-center gap-7 sm:grid-cols-[.85fr_1.15fr] sm:gap-12 lg:grid-cols-2">
        <div className="relative mx-auto w-full max-w-[390px]">
          <div className="relative z-10">
            <Hanger reduce={reduce} />
          </div>
          <Link
            href={`/products/${product.slug}`}
            tabIndex={active ? 0 : -1}
            aria-label={`View ${product.title}`}
            className="group block"
          >
            <motion.div
              onPointerMove={handleTilt}
              onPointerLeave={resetTilt}
              className="relative aspect-[3/4] max-h-[48svh] overflow-hidden border border-[#C8A875]/30 bg-[#090909] shadow-[0_35px_90px_rgba(0,0,0,.65)] sm:max-h-[61svh]"
              style={reduce ? { transformStyle: "preserve-3d" } : { rotateX: rotX, rotateY: rotY, transformStyle: "preserve-3d", perspective: 900 }}
            >
              {product.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={sizedImage(product.image, 1000) ?? product.image}
                  alt={product.title}
                  className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.035]"
                  loading={index === 0 ? "eager" : "lazy"}
                />
              ) : (
                <div className="flex h-full items-center justify-center bg-gradient-to-b from-[#1D4A3B] to-[#0d0c0b] font-serif text-7xl text-[#C8A875]/70">
                  J.
                </div>
              )}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/15 via-transparent to-black/45" />
              <span className="absolute left-3 top-3 bg-[#C8A875] px-3 py-1.5 text-[9px] font-semibold uppercase tracking-[.2em] text-[#11100e]">
                New arrival
              </span>
              <span className="absolute bottom-3 right-3 border border-white/35 bg-black/50 px-3 py-1.5 text-[8px] uppercase tracking-[.2em] text-white">
                Look {String(index + 1).padStart(2, "0")}
              </span>
            </motion.div>
          </Link>
          <div aria-hidden="true" className="mx-auto mt-5 h-5 w-3/4 rounded-[50%] bg-black/70 blur-xl" />
        </div>

        <motion.div
          key={product.id}
          initial={reduce ? false : "hidden"}
          animate={reduce ? undefined : active ? "show" : "hidden"}
          variants={{
            hidden: { opacity: 0, x: 28 },
            show: { opacity: 1, x: 0, transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1], staggerChildren: 0.09, delayChildren: 0.12 } },
          }}
          className="mx-auto w-full max-w-lg text-center text-[#EFE9DE] sm:text-left"
        >
          <motion.p variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } }} className="text-[9px] uppercase tracking-[.38em] text-[#C8A875]">{eyebrow || "JEEVA · The runway edit"}</motion.p>
          {product.brandName && (
            <p className="mt-4 text-[10px] uppercase tracking-[.24em] text-white/55">{product.brandName}</p>
          )}
          <motion.h3 variants={{ hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0 } }} className="mt-2 font-serif text-3xl font-light leading-tight sm:text-5xl">{product.title}</motion.h3>
          <div className="mt-4 flex items-baseline justify-center gap-3 sm:justify-start">
            <span className="text-xl text-[#D8D5CC]">{money(product.price)}</span>
            {product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) && (
              <span className="text-sm text-white/40 line-through">{money(product.compareAtPrice)}</span>
            )}
          </div>
          <p className="mt-3 text-[10px] uppercase tracking-[.18em] text-white/55">
            {sold ? "Currently unavailable" : "Available now"}
          </p>
          <Link
            href={`/products/${product.slug}`}
            tabIndex={active ? 0 : -1}
            className="mt-7 inline-flex border border-[#C8A875] px-7 py-3 text-[9px] uppercase tracking-[.28em] text-[#D8D5CC] transition-colors hover:bg-[#C8A875] hover:text-[#11100e]"
          >
            Discover this look
          </Link>
        </motion.div>
      </div>
    </motion.div>
  );
}

export function FashionRunway({
  products,
  settings,
}: {
  products: RunwayProduct[];
  settings?: { title?: string; eyebrow?: string; description?: string };
}) {
  const reduce = useReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const safeProducts = products.filter((product) => Boolean(product.slug));
  const total = safeProducts.length;
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (total > 0) {
      setActiveIndex(Math.min(total - 1, Math.max(0, Math.floor(latest * total))));
    }
  });

  if (!total) return null;

  return (
    <section aria-label="Fashion new arrivals runway" className="bg-[#0d0c0b] text-[#EFE9DE]">
      <div className="px-5 pb-10 pt-20 text-center sm:pb-14 sm:pt-24">
        <motion.p
          initial={reduce ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.7 }}
          className="text-[9px] uppercase tracking-[.42em] text-[#C8A875]"
        >
          {settings?.eyebrow || "JEEVA · The runway edit"}
        </motion.p>
        <motion.h2
          initial={reduce ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.85, delay: 0.08 }}
          className="mt-4 font-serif text-4xl font-light sm:text-6xl"
        >
          {settings?.title || "New Arrivals"}
        </motion.h2>
        <p className="mx-auto mt-4 max-w-md text-xs leading-6 text-white/50">
          {settings?.description || "Discover the latest pieces, presented one look at a time."}
        </p>
      </div>

      <div ref={trackRef} style={{ height: `${Math.max(total, 1) * 100}svh` }} className="relative">
        <div className="sticky top-0 h-[100svh] min-h-[620px] overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(216, 213, 204,.18),transparent_48%),linear-gradient(110deg,#090909,#143A2F_52%,#090909)]" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#1a1a1a] to-transparent" />
          <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 hidden h-full w-px -translate-x-1/2 bg-gradient-to-b from-transparent via-[#C8A875]/25 to-transparent sm:block" />

          {safeProducts.map((product, index) => (
            <RunwayStep
              key={product.id}
              product={product}
              index={index}
              total={total}
              progress={scrollYProgress}
              active={index === activeIndex}
              reduce={Boolean(reduce)}
              eyebrow={settings?.eyebrow}
            />
          ))}

          <div className="pointer-events-none absolute bottom-5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-3">
            <div className="flex items-center gap-1.5" aria-label={`Look ${activeIndex + 1} of ${total}`}>
              {safeProducts.map((product, index) => (
                <span
                  key={product.id}
                  className={`h-px w-5 transition-all duration-500 sm:w-8 ${index === activeIndex ? "bg-[#D8D5CC]" : "bg-white/25"}`}
                />
              ))}
            </div>
            <span className="text-[8px] uppercase tracking-[.32em] text-white/45">
              {String(activeIndex + 1).padStart(2, "0")} / {String(total).padStart(2, "0")} · Scroll to explore
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function FadeIn({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 26 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.65, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
