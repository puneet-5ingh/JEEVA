"use client";

import { memo, useEffect, useRef, useState, type DragEvent as ReactDragEvent, type FocusEvent as ReactFocusEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import Link from "next/link";
import { useReducedMotion } from "framer-motion";
import type { RunwayProduct } from "@/components/shop/FashionRunway";
import { discountPercent } from "@/lib/catalog";
import { sizedImage } from "@/lib/media-paths";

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

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const DEG = Math.PI / 180;

/* ------------------------------------------------------------------------------------------------
 * Interactive wardrobe rail.
 * Garments hang side-on and close together, like in a wardrobe. The one under the pointer (on a
 * phone: the one in the middle of the rail) turns around on its hanger to face the shopper, and the
 * rest slide apart to make room. Its name and price show under the rail. Tapping a piece opens it.
 * Every garment is also a damped pendulum on its hook: sliding the rail swings them, a mouse brushing
 * past pushes them, hems that meet bump each other, and the price tags swing on their strings.
 * Runs only while the rail is on screen; with reduced motion the garments simply hang facing front.
 * ---------------------------------------------------------------------------------------------- */
const TURN_REST = 70;         // degrees a garment hangs turned when not in focus (side-on)
const SWING_STIFFNESS = 13;   // ≈ 1.7 s swing
const SWING_DAMPING = 1.05;
const MAX_ANGLE = 12;         // degrees
const RAIL_KICK = 0.03;       // swing (deg/s) per change of rail speed (px/s)
const BRUSH = 0.014;          // swing (deg/s) per mouse speed (px/s)
const PIVOT_Y = 5;            // the hook's top, px from the top of the hanger
const COS_REST = Math.cos(TURN_REST * DEG);

type Body = {
  angle: number; omega: number;       // swing on the hook (deg, deg/s)
  cloth: number; clothV: number;      // fabric following the hanger
  tag: number; tagV: number;          // price tag on its string
  turn: number; turnV: number;        // turned on the hanger (deg about the vertical)
  x: number; vx: number;              // slide along the rail (px)
  lift: number; liftV: number;        // lifted a little while in focus (px)
  k: number;                          // each garment hangs a little differently
  phase: number;                      // air movement in the room
  waiting: boolean; arriveAt: number; // still to be hung (entrance)
};

type Parts = { el: HTMLElement; slide: HTMLElement; pend: HTMLElement; garment: HTMLElement; shadow: HTMLElement; tag: HTMLElement; sheen: HTMLElement | null };
type Geometry = { center: number; width: number; length: number };

// Slim wire hanger: the hook loops over the rail and the shoulders sit inside the garment.
function RailHanger() {
  return (
    <div aria-hidden="true" className="relative z-10 -mb-3 w-full">
      <svg viewBox="0 0 240 66" className="block h-16 w-full overflow-visible drop-shadow-[0_3px_3px_rgba(0,0,0,.18)]">
        <path d="M120 4c-7 0-10.5 7.5-5.5 12 3.2 2.9 5.5 4.6 5.5 9" fill="none" stroke="#2f2e2b" strokeWidth="3.2" strokeLinecap="round"/>
        <path d="M120 24 20 53c-5 1.6-4.2 6.4 1 6.4h198c5.2 0 6-4.8 1-6.4L120 24Z" fill="none" stroke="#2f2e2b" strokeWidth="3.4" strokeLinejoin="round"/>
        <path d="M120 27 30 53" fill="none" stroke="#ffffff" strokeOpacity=".35" strokeWidth=".8" strokeLinecap="round"/>
      </svg>
    </div>
  );
}

// One garment on its hanger, with its price tag. Tapping it opens the product page.
const RailItem = memo(function RailItem({ product, index, packed }: { product: RunwayProduct; index: number; packed: boolean }) {
  const was = product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) ? product.compareAtPrice : null;
  const discount = discountPercent(Number(product.price), was ? Number(was) : null);
  const size = packed ? `w-[150px] sm:w-[196px] ${index > 0 ? "-ml-[94px] sm:-ml-[124px]" : ""}` : "w-[60vw] max-w-[240px] sm:w-[220px]";

  return (
    <article data-rail-index={index} className={`relative shrink-0 snap-center ${size}`} style={{ zIndex: index + 1 }}>
      <div data-part="slide" className="relative transition-opacity duration-700 ease-out will-change-transform">
        {/* Soft shadow on the wall */}
        <div
          data-part="shadow"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-[12%] bottom-[3%] top-[58px] rounded-t-[30px] bg-[#3a3126] blur-xl will-change-transform"
          style={{ transformOrigin: "50% 0", opacity: 0.26, transform: `translate3d(10px, 16px, 0) scaleX(${packed ? COS_REST.toFixed(3) : 1})` }}
        />

        {/* Price tag on a string from the hanger (always faces the shopper) */}
        <div data-part="tag" aria-hidden="true" className="pointer-events-none absolute right-[calc(50%+7px)] top-[24px] z-30 flex flex-col items-center will-change-transform" style={{ transformOrigin: "50% 0" }}>
          <span className="h-6 w-px bg-[#8f877a]" />
          <span className="relative -mt-px min-w-[44px] rounded-[2px] border border-[#ddd6ca] bg-white px-1.5 pb-1 pt-2.5 text-center shadow-[0_6px_10px_-6px_rgba(0,0,0,.45)]">
            <span className="absolute left-1/2 top-[3px] h-1 w-1 -translate-x-1/2 rounded-full bg-[#b9b1a4]" />
            <span className="block whitespace-nowrap text-[9px] font-medium leading-tight text-[#161614]">{inr(product.price)}</span>
            {discount > 0 && <span className="block text-[8px] font-semibold leading-tight text-[#a2552f]">-{discount}%</span>}
          </span>
        </div>

        <div
          data-part="pend"
          className="relative will-change-transform"
          style={{ transformOrigin: `50% ${PIVOT_Y}px`, transform: packed ? `perspective(1100px) rotateY(${TURN_REST}deg)` : undefined }}
        >
          <RailHanger />
          <div data-part="garment" className="relative aspect-[3/4]" style={{ transformOrigin: "50% 0" }}>
            <Link
              href={`/products/${product.slug}`}
              aria-label={`View ${product.title}, ${inr(product.price)}${discount > 0 ? `, ${discount}% off` : ""}`}
              className="group absolute inset-0 block overflow-hidden rounded-t-[22px] bg-[#ddd7cc] shadow-[0_22px_34px_-20px_rgba(40,30,15,.6)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#161614]"
            >
              {product.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={sizedImage(product.image) ?? product.image} alt={product.title} draggable={false} loading={index < 6 ? "eager" : "lazy"} decoding="async" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full items-center justify-center font-serif text-5xl text-[#b5a991]">J.</div>
              )}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-transparent to-black/15" />
              {/* Light sliding over the fabric as it turns */}
              <div data-part="sheen" aria-hidden="true" className="pointer-events-none absolute inset-y-0 -left-1/2 w-[200%] bg-[linear-gradient(105deg,transparent_38%,rgba(255,255,255,.22)_48%,rgba(255,255,255,.06)_55%,transparent_64%)] will-change-transform" />
              {discount > 0 && <span className="absolute right-3 top-4 bg-[#161614] px-2 py-1 text-[9px] font-semibold tracking-[.1em] text-white">-{discount}% OFF</span>}
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
});

export function FashionBoutiqueRail({
  products,
  settings,
}: {
  products: RunwayProduct[];
  settings: BoutiqueRailSettings;
}) {
  const reduce = Boolean(useReducedMotion());
  const [dragging, setDragging] = useState(false);
  const [edges, setEdges] = useState({ start: true, end: true });
  const [canHover, setCanHover] = useState(true);
  // The piece facing the shopper (-1: none). Its name and price show under the rail.
  const [active, setActive] = useState(-1);
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const sim = useRef({ bodies: [] as Body[], hover: -1, active: -2, canHover: true, lastMoveAt: 0 });
  const drag = useRef({ active: false, startX: 0, startScroll: 0, moved: false, lastX: 0, lastT: 0, v: 0, glide: 0 });

  const curated = !settings.enabled || !products.length ? [] : settings.useAllProducts
    ? products
    : settings.productIds.map((id) => products.find((product) => product.id === id)).filter((p): p is RunwayProduct => Boolean(p));
  const listKey = curated.map((p) => p.id).join(",");
  const packed = !reduce;

  // The physics loop.
  useEffect(() => {
    const section = sectionRef.current;
    const track = trackRef.current;
    if (!section || !track || !listKey) return;
    const s = sim.current;
    const hoverQuery = window.matchMedia("(hover: hover) and (pointer: fine)");
    const syncHover = () => { s.canHover = hoverQuery.matches; setCanHover(hoverQuery.matches); };
    syncHover();
    hoverQuery.addEventListener("change", syncHover);

    const parts: Parts[] = [...section.querySelectorAll<HTMLElement>("[data-rail-index]")].map((el) => ({
      el,
      slide: el.querySelector<HTMLElement>('[data-part="slide"]')!,
      pend: el.querySelector<HTMLElement>('[data-part="pend"]')!,
      garment: el.querySelector<HTMLElement>('[data-part="garment"]')!,
      shadow: el.querySelector<HTMLElement>('[data-part="shadow"]')!,
      tag: el.querySelector<HTMLElement>('[data-part="tag"]')!,
      sheen: el.querySelector<HTMLElement>('[data-part="sheen"]'),
    }));
    const updateEdges = () => {
      const max = track.scrollWidth - track.clientWidth;
      const next = { start: track.scrollLeft <= 4, end: track.scrollLeft >= max - 4 };
      setEdges((old) => (old.start === next.start && old.end === next.end ? old : next));
    };
    updateEdges();
    track.addEventListener("scroll", updateEdges, { passive: true });
    const cleanupBase = () => { hoverQuery.removeEventListener("change", syncHover); track.removeEventListener("scroll", updateEdges); };
    if (reduce) return cleanupBase;

    s.bodies = parts.map((_, i) => ({
      angle: 0, omega: 0, cloth: 0, clothV: 0, tag: 0, tagV: 0, turn: TURN_REST, turnV: 0, x: 0, vx: 0, lift: 0, liftV: 0,
      k: SWING_STIFFNESS * (0.84 + ((i * 7) % 5) * 0.08), phase: i * 1.73, waiting: false, arriveAt: 0,
    }));
    s.active = -2;

    const measure = (): Geometry[] => parts.map((p) => ({
      center: p.el.offsetLeft + p.el.offsetWidth / 2,
      width: p.garment.offsetWidth,
      length: p.garment.offsetTop + p.garment.offsetHeight - PIVOT_Y,
    }));
    let geo = measure();
    // How far the others slide apart so the piece facing front has room.
    const room = () => {
      const width = geo[0]?.width ?? 0;
      const step = geo.length > 1 ? (geo[1]!.center - geo[0]!.center) : width;
      return Math.max(0, (width - step) / 2 + 14);
    };
    let gap = room();

    // Entrance: already on screen → the garments settle with a gentle sway, as if just hung.
    // Further down the page → they are hung one by one, sliding in along the rail, when it comes into view.
    const box = section.getBoundingClientRect();
    let pendingEntrance = !(box.top < window.innerHeight * 0.9 && box.bottom > 0);
    s.bodies.forEach((b, i) => {
      const slide = parts[i]?.slide;
      if (pendingEntrance && slide) {
        b.waiting = true;
        b.x = 220 + i * 26;
        slide.style.opacity = "0";
        slide.style.transform = `translate3d(${b.x}px, 0, 0)`;
      } else {
        b.omega = (i % 2 ? -1 : 1) * (12 + (i % 3) * 6);
      }
    });

    // The piece in the middle of the visible rail (phones have no hover).
    const centred = () => {
      const middle = track.scrollLeft + track.clientWidth / 2;
      let best = 0;
      let bestDistance = Infinity;
      geo.forEach((g, i) => { const d = Math.abs(g.center - middle); if (d < bestDistance) { bestDistance = d; best = i; } });
      return best;
    };

    let raf = 0;
    let last = 0;
    let prevScroll = track.scrollLeft;
    let smoothV = 0;
    let prevSmoothV = 0;

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const elapsed = last ? clamp((now - last) / 1000, 0, 1 / 20) : 1 / 60;
      last = now;
      const t = now / 1000;

      // How fast the rail itself is sliding (any way it is moved).
      const scroll = track.scrollLeft;
      const v = (scroll - prevScroll) / elapsed;
      prevScroll = scroll;
      smoothV += (v - smoothV) * 0.45;
      const railKick = clamp(-(smoothV - prevSmoothV) * RAIL_KICK, -80, 80);
      prevSmoothV = smoothV;

      const bodies = s.bodies;
      for (const b of bodies) if (!b.waiting) b.omega += railKick;

      // Which piece faces the shopper.
      const focus = s.hover >= 0 ? s.hover : s.canHover ? -1 : centred();
      if (focus !== s.active) {
        s.active = focus;
        setActive(focus);
        parts.forEach((p, i) => { p.el.style.zIndex = i === focus ? "60" : String(i + 1); });
      }

      const steps = 2;
      const dt = elapsed / steps;
      for (let step = 0; step < steps; step += 1) {
        bodies.forEach((b, i) => {
          if (b.waiting) {
            if (now < b.arriveAt) return;
            b.waiting = false;
            const slide = parts[i]?.slide;
            if (slide) slide.style.opacity = "1";
          }
          // Slide apart around the piece in focus (sliding also swings the garment).
          const targetX = s.active < 0 || i === s.active ? 0 : i < s.active ? -gap : gap;
          const ax = 110 * (targetX - b.x) - 17 * b.vx;
          b.vx += ax * dt;
          b.x += b.vx * dt;
          b.omega += ax * dt * RAIL_KICK;
          // Turn round on the hanger to face the shopper, or back to side-on. Turning wobbles it a little.
          const aTurn = 85 * ((i === s.active ? 0 : TURN_REST) - b.turn) - 15 * b.turnV;
          b.turnV += aTurn * dt;
          b.turn += b.turnV * dt;
          b.omega += aTurn * dt * 0.01;
          // Pendulum, with a breath of air.
          const air = 0.45 * Math.sin(t * 0.8 + b.phase) + 0.2 * Math.sin(t * 2.1 + b.phase * 1.6);
          b.omega = clamp(b.omega + (-b.k * (b.angle - air) - SWING_DAMPING * b.omega) * dt, -200, 200);
          b.angle += b.omega * dt;
          if (Math.abs(b.angle) > MAX_ANGLE) { b.angle = Math.sign(b.angle) * MAX_ANGLE; b.omega *= -0.3; }
          // Fabric trails the hanger; the tag swings on its string.
          b.clothV += (70 * (b.angle - b.cloth) - 10 * b.clothV) * dt;
          b.cloth += b.clothV * dt;
          b.tagV += (24 * (b.angle - b.tag) - 2.4 * b.tagV) * dt;
          b.tag += b.tagV * dt;
          // The piece in focus comes forward a touch.
          const liftTarget = i === s.active ? (i === s.hover ? -6 : -4) : 0;
          b.liftV += (140 * (liftTarget - b.lift) - 20 * b.liftV) * dt;
          b.lift += b.liftV * dt;
        });
        // Hems that meet push each other apart, passing the swing along the rail.
        for (let i = 0; i < bodies.length - 1; i += 1) {
          const a = bodies[i];
          const c = bodies[i + 1];
          const ga = geo[i];
          const gc = geo[i + 1];
          if (!a || !c || !ga || !gc || a.waiting || c.waiting) continue;
          const hemA = ga.center + a.x - ga.length * Math.sin(a.angle * DEG);
          const hemC = gc.center + c.x - gc.length * Math.sin(c.angle * DEG);
          const overlap = (ga.width * Math.abs(Math.cos(a.turn * DEG)) + gc.width * Math.abs(Math.cos(c.turn * DEG))) * 0.46 - (hemC - hemA);
          if (overlap > 0) {
            const push = Math.min(overlap, 30) * 4.5;
            a.omega += push * dt * 60 / steps;
            c.omega -= push * dt * 60 / steps;
          }
        }
      }

      bodies.forEach((b, i) => {
        const p = parts[i];
        if (b.waiting || !p) return;
        const scale = 1 - b.lift * 0.004;
        const facing = Math.abs(Math.cos(b.turn * DEG));
        p.slide.style.transform = `translate3d(${b.x.toFixed(2)}px, ${b.lift.toFixed(2)}px, 0)`;
        p.pend.style.transform = `perspective(1100px) rotateY(${(b.turn + b.angle * 0.5).toFixed(2)}deg) rotate(${b.angle.toFixed(3)}deg) scale(${scale.toFixed(4)})`;
        p.garment.style.transform = `skewX(${clamp((b.angle - b.cloth) * 0.4, -3, 3).toFixed(2)}deg)`;
        p.tag.style.transform = `rotate(${b.tag.toFixed(2)}deg)`;
        if (p.sheen) p.sheen.style.transform = `translateX(${(-b.angle * 4 - b.turn * 0.6).toFixed(2)}%)`;
        p.shadow.style.transform = `translate3d(${(10 - b.angle * 1.6).toFixed(1)}px, ${(16 - b.lift * 0.8).toFixed(1)}px, 0) rotate(${(b.angle * 0.6).toFixed(2)}deg) scaleX(${(0.06 + facing * 0.94).toFixed(3)})`;
        p.shadow.style.opacity = clamp(0.2 + facing * 0.1 + b.lift * -0.01, 0.18, 0.36).toFixed(2);
      });
    };

    const start = () => { if (!raf) { last = 0; prevScroll = track.scrollLeft; raf = requestAnimationFrame(frame); } };
    const stop = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };

    const observer = new IntersectionObserver((entries) => {
      const visible = entries.some((entry) => entry.isIntersecting);
      if (visible && pendingEntrance) {
        pendingEntrance = false;
        const at = performance.now();
        s.bodies.forEach((b, i) => { b.arriveAt = at + Math.min(i, 10) * 90; });
      }
      if (visible) start(); else stop();
    }, { threshold: 0.2 });
    observer.observe(section);

    const onResize = () => { geo = measure(); gap = room(); updateEdges(); };
    window.addEventListener("resize", onResize);

    return () => {
      stop();
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      cancelAnimationFrame(drag.current.glide);
      cleanupBase();
    };
  }, [listKey, reduce]);

  if (!curated.length) return null;
  const piece = active >= 0 ? curated[active] : undefined;
  const pieceWas = piece?.compareAtPrice && Number(piece.compareAtPrice) > Number(piece.price) ? piece.compareAtPrice : null;
  const pieceOff = piece ? discountPercent(Number(piece.price), pieceWas ? Number(pieceWas) : null) : 0;

  const itemAt = (target: EventTarget | null) => {
    const el = (target as Element | null)?.closest?.("[data-rail-index]") as HTMLElement | null;
    return el ? Number(el.dataset.railIndex) : -1;
  };

  // Mouse drag slides the rail (touch and the scrollbar scroll natively); on release it glides on.
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (event.pointerType !== "mouse" || event.button !== 0 || !track) return;
    cancelAnimationFrame(drag.current.glide);
    // Snapping fights manual scrolling, so switch it off while the mouse is held down.
    track.style.scrollSnapType = "none";
    track.style.scrollBehavior = "auto";
    // No pointer capture: capturing on mousedown sends the click to this container instead of the garment.
    drag.current = { ...drag.current, active: true, startX: event.clientX, startScroll: track.scrollLeft, moved: false, lastX: event.clientX, lastT: performance.now(), v: 0 };
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    const section = sectionRef.current;
    if (section) section.style.setProperty("--spot-x", `${event.clientX - section.getBoundingClientRect().left}px`);
    const d = drag.current;
    if (d.active && track) {
      const dx = event.clientX - d.startX;
      if (!d.moved && Math.abs(dx) > 5) { d.moved = true; setDragging(true); sim.current.hover = -1; }
      track.scrollLeft = d.startScroll - dx;
      const now = performance.now();
      const dt = Math.max(1, now - d.lastT) / 1000;
      d.v = d.v * 0.6 + ((d.lastX - event.clientX) / dt) * 0.4;
      d.lastX = event.clientX;
      d.lastT = now;
      return;
    }
    if (event.pointerType !== "mouse") return;
    const i = itemAt(event.target);
    if (reduce) { setActive(i); return; }
    sim.current.hover = i;
    const body = sim.current.bodies[i];
    if (!body) return;
    // Brushing past a garment pushes its hem the way the hand moves (more near the hem).
    const now = performance.now();
    const dt = Math.max(8, now - sim.current.lastMoveAt) / 1000;
    sim.current.lastMoveAt = now;
    const vx = clamp(event.movementX / dt, -3000, 3000);
    const garment = (event.target as Element).closest("[data-rail-index]")?.querySelector('[data-part="garment"]');
    const rect = garment?.getBoundingClientRect();
    const low = rect ? clamp((event.clientY - rect.top) / rect.height, 0.15, 1) : 0.5;
    body.omega += clamp(-vx * BRUSH * low, -40, 40);
  };
  const endDrag = () => {
    const d = drag.current;
    const track = trackRef.current;
    if (!d.active || !track) return;
    d.active = false;
    setDragging(false);
    let v = clamp(d.v, -4000, 4000);
    if (Math.abs(v) < 150) { track.style.scrollSnapType = ""; return; }
    let prev = performance.now();
    const glide = (now: number) => {
      const dt = (now - prev) / 1000;
      prev = now;
      track.scrollLeft += v * dt;
      v *= Math.pow(0.004, dt);
      if (Math.abs(v) > 40) d.glide = requestAnimationFrame(glide);
      else track.style.scrollSnapType = "";
    };
    d.glide = requestAnimationFrame(glide);
  };
  const onPointerLeave = () => { endDrag(); sim.current.hover = -1; if (reduce) setActive(-1); };
  // Stops the browser from dragging the photo itself, which cancels the rail drag.
  const onDragStart = (event: ReactDragEvent<HTMLDivElement>) => event.preventDefault();
  // A drag should slide the rail, not open the garment underneath the pointer.
  const onClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (drag.current.moved) {
      event.preventDefault();
      event.stopPropagation();
      drag.current.moved = false;
    }
  };
  const onFocusCapture = (event: ReactFocusEvent<HTMLDivElement>) => {
    const i = itemAt(event.target);
    sim.current.hover = i;
    if (reduce) setActive(i);
  };
  const onBlurCapture = () => { sim.current.hover = -1; if (reduce) setActive(-1); };
  const slideBy = (direction: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({ left: direction * track.clientWidth * 0.6, behavior: "smooth" });
  };

  const arrow = "absolute top-[46%] z-[70] hidden h-10 w-10 -translate-y-1/2 place-items-center rounded-full border border-[#161614]/15 bg-white/80 text-[#161614] shadow-[0_8px_20px_-10px_rgba(0,0,0,.4)] backdrop-blur transition duration-300 hover:bg-[#161614] hover:text-white disabled:pointer-events-none disabled:opacity-0 sm:grid";

  return (
    <section
      ref={sectionRef}
      aria-label="JEEVA boutique rail new arrivals"
      className="relative isolate overflow-hidden bg-[#ebe8e2] py-12 text-[#161614] sm:py-16"
      style={{ ["--spot-x" as string]: "50%" }}
    >
      {/* The room: soft light from above, a lamp that follows the hand, and the floor line. */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_70%_60%_at_50%_0%,rgba(255,255,255,.75),transparent_70%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 hidden bg-[radial-gradient(circle_at_var(--spot-x)_45%,rgba(255,255,255,.55),transparent_30%)] sm:block" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-28 bg-gradient-to-t from-[#ddd8ce] to-transparent" />

      <div className="mx-auto max-w-7xl px-5 text-center">
        <p className="text-[9px] uppercase tracking-[.42em] text-[#8f7a55]">{settings.eyebrow || "JEEVA · The boutique edit"}</p>
        <h2 className="mt-3 font-serif text-3xl font-light tracking-wide sm:text-4xl">{settings.title || "New Arrivals"}</h2>
        {settings.description && <p className="mx-auto mt-3 max-w-sm text-xs leading-5 text-[#7d7a74]">{settings.description}</p>}
      </div>

      <div className="relative mx-auto mt-6 max-w-[1600px] px-3 sm:mt-8 sm:px-5">
        <button type="button" aria-label="Slide the rail left" disabled={edges.start} onClick={() => slideBy(-1)} className={`${arrow} left-3 sm:left-6`}>
          <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <button type="button" aria-label="Slide the rail right" disabled={edges.end} onClick={() => slideBy(1)} className={`${arrow} right-3 sm:right-6`}>
          <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>

        <div
          ref={trackRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerLeave={onPointerLeave}
          onPointerCancel={endDrag}
          onClickCapture={onClickCapture}
          onDragStart={onDragStart}
          onFocusCapture={onFocusCapture}
          onBlurCapture={onBlurCapture}
          className={`select-none touch-pan-x overflow-x-auto overscroll-x-contain [scrollbar-color:#b3aa9b_transparent] [scrollbar-width:thin] ${dragging ? "cursor-grabbing" : "cursor-grab snap-x snap-mandatory"}`}
        >
          <div className={`relative flex w-max min-w-full justify-center px-12 pb-10 pt-10 sm:px-24 ${packed ? "" : "gap-6"}`}>
            {/* The rail on its wall brackets */}
            <div aria-hidden="true" className="pointer-events-none absolute left-6 right-6 top-[41px] z-0 h-[5px] rounded-full bg-gradient-to-b from-[#76746f] via-[#3b3a37] to-[#1f1e1c] shadow-[0_8px_10px_-5px_rgba(0,0,0,.35)] sm:left-12 sm:right-12">
              <span className="absolute inset-x-2 top-px h-px rounded-full bg-white/40" />
              {["-left-1", "-right-1"].map((side) => (
                <span key={side} className={`absolute ${side} top-1/2 -translate-y-1/2`}>
                  <span className="absolute bottom-0 left-1/2 h-[30px] w-[3px] -translate-x-1/2 rounded-full bg-[#3b3a37]" />
                  <span className="relative block h-3 w-3 rounded-full bg-[radial-gradient(circle_at_35%_30%,#8d8b86,#2d2c2a)] shadow-[0_2px_4px_rgba(0,0,0,.35)]" />
                </span>
              ))}
            </div>
            {curated.map((product, index) => (
              <RailItem key={product.id} product={product} index={index} packed={packed} />
            ))}
          </div>
        </div>

        {/* The piece facing the shopper */}
        <div className="mx-auto min-h-[86px] max-w-2xl px-4 text-center" aria-live="off">
          {piece ? (
            <div key={piece.id} className="runway-product-enter">
              <p className="font-serif text-2xl leading-tight sm:text-[28px]">
                {piece.title}
                <span className="ml-3 align-middle font-sans text-sm text-[#7d7a74]">{inr(piece.price)}</span>
                {pieceWas && <span className="ml-2 align-middle font-sans text-xs text-[#7d7a74]/70 line-through">{inr(pieceWas)}</span>}
                {pieceOff > 0 && <span className="ml-2 align-middle bg-[#161614] px-1.5 py-0.5 font-sans text-[9px] font-semibold tracking-[.1em] text-white">-{pieceOff}% OFF</span>}
              </p>
              <p className="mt-2 text-[9px] uppercase tracking-[.26em] text-[#8f7a55]">{piece.brandName || "JEEVA"} · {piece.inStock ? "Available now" : "Currently unavailable"}</p>
            </div>
          ) : (
            <p className="pt-1 font-serif text-2xl text-[#161614]/55">{curated.length} {curated.length === 1 ? "piece" : "pieces"} on the rail</p>
          )}
          <p className="mt-3 text-[10px] tracking-wide text-[#7d7a74]">
            {canHover ? "Hover a piece to turn it around · Click to open it" : "Swipe along the rail · Tap a piece to open it"}
          </p>
        </div>
      </div>
    </section>
  );
}
