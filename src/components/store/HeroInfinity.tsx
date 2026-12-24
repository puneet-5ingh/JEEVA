"use client";

import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

// Tuning: spin in degrees per second (minus = clockwise), lean, swing and float.
const SPIN = -360 / 16; // one turn in 16 s, clockwise
const TILT = 12; // lean to the right, degrees
const SWING = 30; // forward/back swing, degrees (varies every pass)
const FLOAT_Y = 6;
const FLOAT_X = 7;
const HAND = true; // "spin me" hint until it is turned once

// One closed lemniscate, and the two diagonal sweeps that cross in the middle (front over back).
const LOOP = "M100 50C84 28 64 18 46 18C26 18 14 33 14 50C14 67 26 82 46 82C64 82 84 72 100 50C116 28 136 18 154 18C174 18 186 33 186 50C186 67 174 82 154 82C136 82 116 72 100 50Z";
const FRONT = "M14 50C14 67 26 82 46 82C64 82 84 72 100 50C116 28 136 18 154 18C174 18 186 33 186 50";
const BACK = "M186 50C186 67 174 82 154 82C136 82 116 72 100 50C84 28 64 18 46 18C26 18 14 33 14 50";
const WIDTH = 15; // ribbon width

// The same loop as eight cubic curves, sampled once to build the ribbon's side walls (so it stays solid
// when seen edge-on). Each wall is a small plate standing on the outline, facing outward.
const CURVES: [number, number][][] = [
  [[100, 50], [84, 28], [64, 18], [46, 18]], [[46, 18], [26, 18], [14, 33], [14, 50]],
  [[14, 50], [14, 67], [26, 82], [46, 82]], [[46, 82], [64, 82], [84, 72], [100, 50]],
  [[100, 50], [116, 28], [136, 18], [154, 18]], [[154, 18], [174, 18], [186, 33], [186, 50]],
  [[186, 50], [186, 67], [174, 82], [154, 82]], [[154, 82], [136, 82], [116, 72], [100, 50]],
];
type Wall = { x: number; y: number; len: number; angle: number; light: number };
function buildWalls(samples: number): Wall[] {
  const centre: { x: number; y: number; nx: number; ny: number }[] = [];
  for (const c of CURVES) {
    const [p0, p1, p2, p3] = c as [[number, number], [number, number], [number, number], [number, number]];
    for (let i = 0; i < samples; i += 1) {
      const t = i / samples;
      const m = 1 - t;
      const x = m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0];
      const y = m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1];
      const dx = 3 * m * m * (p1[0] - p0[0]) + 6 * m * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
      const dy = 3 * m * m * (p1[1] - p0[1]) + 6 * m * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
      const l = Math.hypot(dx, dy) || 1;
      centre.push({ x, y, nx: -dy / l, ny: dx / l });
    }
  }
  const walls: Wall[] = [];
  for (const side of [1, -1]) {
    const pts = centre.map((p) => ({ x: p.x + p.nx * (WIDTH / 2) * side, y: p.y + p.ny * (WIDTH / 2) * side }));
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i]!;
      const b = pts[(i + 1) % pts.length]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
      // Light from the upper left: walls facing it are brighter, the far ones darker, so the edge reads as a solid form.
      const facing = Math.cos(((angle + (side > 0 ? 90 : -90)) - 225) * (Math.PI / 180));
      walls.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, len: len + 1.2, angle, light: 0.78 + 0.32 * facing });
    }
  }
  return walls.map((w) => ({ x: Math.round(w.x * 100) / 100, y: Math.round(w.y * 100) / 100, len: Math.round(w.len * 100) / 100, angle: Math.round(w.angle * 10) / 10, light: Math.round(w.light * 100) / 100 }));
}
// Phones get a lighter build (fewer plates) so the spin stays smooth; computers get the fine one.
const WALLS_LIGHT = buildWalls(12);
const WALLS_FINE = buildWalls(24);
const ENGRAVING = "JEEVA · ".repeat(6);

/**
 * The JEEVA infinity in 3D: a chrome-silver ribbon with real thickness and a shiny edge (stacked layers,
 * pure CSS 3D), "JEEVA · JEEVA" engraved along it and "JEEVA" on its sides. Gold and silver stars fly off
 * while it is spun. It spins clockwise (one turn in 16 s), leans, swings and floats; it
 * can be spun by finger or mouse in any direction (faster flick = faster spin) and eases back to its own
 * clockwise spin, whose speed drifts a little. The page
 * does not scroll while it is being spun, and it pauses when off screen. Decorative only.
 */
export default function HeroInfinity({ dark }: { dark: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const floatEl = useRef<HTMLDivElement>(null);
  const s = useRef({ angle: 24, velocity: SPIN, pitch: 0, pitchVelocity: 0, dragging: false, lastX: 0, lastY: 0, lastT: 0 });
  const [hint, setHint] = useState(HAND);
  const [fine, setFine] = useState(false);
  useEffect(() => {
    setFine(window.matchMedia("(min-width: 768px)").matches && (navigator.hardwareConcurrency ?? 4) > 4);
  }, []);
  const sky = useRef<HTMLDivElement>(null);
  const lastStar = useRef(0);
  const starBudget = useRef(0);

  // Twinkling silver stars that fly out from the finger while the infinity is being spun.
  const sparkle = (clientX: number, clientY: number, count: number, force: number) => {
    const host = sky.current;
    if (!host || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = host.getBoundingClientRect();
    for (let i = 0; i < count; i += 1) {
      const star = document.createElement("span");
      // Two kinds: four-point stars, and tiny round glitter that flies further.
      const glitter = Math.random() < 0.45;
      const size = glitter ? 2.5 + Math.random() * 3.5 : 7 + Math.random() * 13;
      const a = Math.random() * Math.PI * 2;
      const dist = (glitter ? 140 + Math.random() * 220 : 90 + Math.random() * 170) * force;
      star.className = glitter ? "jeeva-star jeeva-glitter" : "jeeva-star";
      star.style.color = Math.random() < 0.5 ? "#F3D27A" : "#FFFFFF";
      star.style.left = `${clientX - box.left}px`;
      star.style.top = `${clientY - box.top}px`;
      star.style.width = `${size}px`;
      star.style.height = `${size}px`;
      star.style.setProperty("--tx", `${Math.cos(a) * dist}px`);
      star.style.setProperty("--ty", `${Math.sin(a) * dist - 30}px`);
      star.style.setProperty("--r", `${(Math.random() - 0.5) * 220}deg`);
      star.style.setProperty("--d", `${1400 + Math.random() * 1300}ms`);
      if (!glitter) star.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 0C12.8 7.6 16.4 11.2 24 12C16.4 12.8 12.8 16.4 12 24C11.2 16.4 7.6 12.8 0 12C7.6 11.2 11.2 7.6 12 0Z" fill="currentColor"/></svg>';
      star.addEventListener("animationend", () => star.remove(), { once: true });
      host.appendChild(star);
    }
  };

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const base = reduced ? 0 : SPIN;
    let frame = 0;
    let running = false;
    let last = performance.now();
    const start = last;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = s.current;
      const t = (now - start) / 1000;
      if (!st.dragging) {
        // Auto spin is always clockwise; its speed drifts a little so it never feels mechanical.
        const target = base * (1 + 0.28 * Math.sin(t * 0.37) + 0.14 * Math.sin(t * 1.13 + 0.7));
        st.velocity += (target - st.velocity) * Math.min(1, dt * 0.9);
        st.angle += st.velocity * dt;
        // An up/down flick keeps turning, slows down, then settles back upright.
        st.pitchVelocity *= Math.exp(-dt * 1.6);
        st.pitch += st.pitchVelocity * dt;
        st.pitch += (0 - st.pitch) * Math.min(1, dt * 0.7);
      }
      // Two slow waves of different length, so no two swings look the same.
      const swing = reduced ? 10 : SWING * (0.55 * Math.sin(t * 0.61) + 0.45 * Math.sin(t * 0.23 + 1.3));
      const lean = TILT + (reduced ? 0 : 3 * Math.sin(t * 0.8));
      // Stars keep coming off the ribbon for as long as it spins faster than its own pace, and how many
      // depends on how fast: a gentle turn gives a few, a hard flick a shower (up to about 60 a second).
      const excess = Math.abs(st.velocity - base) + Math.abs(st.pitchVelocity);
      if (!reduced && wrap.current) {
        // About 3 a second while it turns on its own, more the faster it is spun.
        starBudget.current += dt * (3 + Math.min(60, Math.max(0, excess - 40) / 12));
        const box = wrap.current.getBoundingClientRect();
        while (starBudget.current >= 1) {
          starBudget.current -= 1;
          const u = Math.random() * Math.PI * 2;
          const k = 1 + Math.sin(u) ** 2;
          const px = 100 + (86 * Math.cos(u)) / k;
          const py = 50 + (86 * Math.sin(u) * Math.cos(u)) / k;
          sparkle(box.left + (px / 200) * box.width, box.top + (py / 100) * (box.width / 2), 1, 0.6 + Math.min(1.2, excess / 800));
        }
      }
      if (body.current) body.current.style.transform = `rotateZ(${lean}deg) rotateX(${swing + st.pitch}deg) rotateY(${st.angle}deg)`;
      if (floatEl.current && !reduced) floatEl.current.style.transform = `translate(${FLOAT_X * Math.sin(t * 0.7)}px, ${FLOAT_Y * Math.sin(t * 1.1)}px)`;
      if (running) frame = requestAnimationFrame(tick);
    };
    const play = () => { if (!running) { running = true; last = performance.now(); frame = requestAnimationFrame(tick); } };
    const pause = () => { running = false; cancelAnimationFrame(frame); };
    const io = new IntersectionObserver(([e]) => (e?.isIntersecting ? play() : pause()));
    if (wrap.current) io.observe(wrap.current);
    return () => { pause(); io.disconnect(); };
  }, []);

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    Object.assign(s.current, { dragging: true, lastX: e.clientX, lastY: e.clientY, lastT: performance.now(), velocity: 0, pitchVelocity: 0 });
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = s.current;
    if (!st.dragging) return;
    const now = performance.now();
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    const secs = Math.max(0.016, (now - st.lastT) / 1000);
    // Left/right turns it around its upright axis; up/down tips it over. Any direction works.
    st.angle += dx * 0.7;
    st.pitch -= dy * 0.7;
    st.velocity = (dx * 0.7) / secs;
    st.pitchVelocity = (-dy * 0.7) / secs;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.lastT = now;
    if (Math.abs(dx) + Math.abs(dy) > 2) setHint(false);
    // From the finger too: faster movement, more stars.
    const fingerSpeed = Math.hypot(dx, dy) / secs; // px per second
    if (now - lastStar.current > 40 && fingerSpeed > 60) {
      lastStar.current = now;
      sparkle(e.clientX, e.clientY, Math.min(4, 1 + Math.floor(fingerSpeed / 700)), 0.7 + Math.min(1, fingerSpeed / 2500));
    }
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const st = s.current;
    if (st.dragging) {
      // A last burst on release, bigger for a harder flick.
      const speed = Math.min(1, (Math.abs(st.velocity) + Math.abs(st.pitchVelocity)) / 1500);
      if (speed > 0.08) sparkle(e.clientX, e.clientY, 4 + Math.round(speed * 8), 0.8 + speed);
    }
    st.dragging = false;
  };

  const depth = 17;
  const layers = fine ? 22 : 12; // inner fill; the side walls make the outside solid
  const walls = fine ? WALLS_FINE : WALLS_LIGHT;

  return (
    <div ref={wrap} className="relative mx-auto w-[140px] sm:w-[220px]">
      <div
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        role="img"
        aria-label="JEEVA infinity. Drag to spin."
        className="relative aspect-[2/1] w-full cursor-grab touch-none select-none active:cursor-grabbing"
        style={{ perspective: "1200px" }}
      >
        <svg width="0" height="0" className="absolute" aria-hidden="true">
          <defs>
            <linearGradient id="hero-inf-chrome" x1="0" y1="18" x2="0" y2="82" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#FFFFFF" /><stop offset="0.3" stopColor="#E2E2E2" /><stop offset="0.5" stopColor="#5E5E5E" />
              <stop offset="0.62" stopColor="#F2F2F2" /><stop offset="0.8" stopColor="#8A8A8A" /><stop offset="1" stopColor="#2A2A2A" />
            </linearGradient>
            <linearGradient id="hero-inf-edge" x1="0" y1="18" x2="0" y2="82" gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#D9D9D9" /><stop offset="0.45" stopColor="#7A7A7A" /><stop offset="0.55" stopColor="#B5B5B5" /><stop offset="1" stopColor="#5A5A5A" />
            </linearGradient>
            <path id="hero-inf-front" d={FRONT} />
            <path id="hero-inf-back" d={BACK} />
          </defs>
        </svg>
        <div className="absolute inset-0">
        <div ref={floatEl} className="absolute inset-0" style={{ perspective: "1200px", willChange: "transform" }}>
          <div className="absolute -bottom-5 left-1/2 h-5 w-2/3 -translate-x-1/2 rounded-[50%] blur-xl" style={{ background: dark ? "rgba(0,0,0,0.7)" : "rgba(0,0,0,0.25)" }} />
          <div ref={body} className="absolute inset-0" style={{ transformStyle: "preserve-3d", willChange: "transform" }}>
            {/* thickness: the same ribbon repeated in depth, darker in the middle like a chrome edge */}
            {Array.from({ length: layers }, (_, i) => {
              const f = i / (layers - 1);
              // Chrome edge: a bright band near the middle of the thickness, darker toward both faces.
              const light = 0.55 + 0.75 * Math.exp(-(((f - 0.42) / 0.18) ** 2)) + 0.25 * Math.exp(-(((f - 0.8) / 0.08) ** 2));
              return (
                <svg key={i} viewBox="0 0 200 100" className="absolute inset-0 h-full w-full overflow-visible" style={{ transform: `translateZ(${(-depth / 2 + f * depth).toFixed(2)}px)` }}>
                  <path d={LOOP} fill="none" stroke="url(#hero-inf-edge)" strokeWidth={WIDTH} strokeLinejoin="round" style={{ filter: `brightness(${light.toFixed(2)})` }} />
                </svg>
              );
            })}
            {/* side walls: chrome plates standing on both edges of the ribbon */}
            {walls.map((w, i) => (
              <div key={i} className="absolute" style={{
                left: `${w.x / 2}%`,
                top: `${w.y}%`,
                width: `${w.len / 2}%`,
                height: `${depth}px`,
                transform: `translate(-50%, -50%) rotateZ(${w.angle}deg) rotateX(90deg)`,
                background: "linear-gradient(180deg, #5A5A5A 0%, #DADADA 30%, #FFFFFF 46%, #9A9A9A 62%, #3E3E3E 100%)",
                filter: `brightness(${w.light})`,
              }} />
            ))}
            <SideLabel depth={depth} side="left" />
            <SideLabel depth={depth} side="right" />
            <Face z={depth / 2 + 0.5} />
            <Face z={depth / 2 + 0.5} back />
          </div>
        </div>
        </div>
      </div>
      <div ref={sky} aria-hidden="true" className="pointer-events-none absolute -inset-40 overflow-visible" />
      {hint && (
        <span aria-hidden="true" className={`pointer-events-none absolute -bottom-4 -right-7 block h-10 w-10 ${dark ? "text-white" : "text-[#0A0A0A]"}`}>
          {/* a curved arrow shows the turn; the hand presses and sweeps along it */}
          <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full opacity-60" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
            <path d="M8 14a14 9 0 0 1 24 0" strokeDasharray="2.5 3" />
            <path d="M29 9.5 32 14l-5 .6" />
          </svg>
          <svg viewBox="0 0 24 24" className="jeeva-coin-hand absolute left-2 top-3 h-6 w-6 drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M22 14a8 8 0 0 1-8 8" />
            <path d="M18 11v-1a2 2 0 0 0-4 0" />
            <path d="M14 10V9a2 2 0 0 0-4 0v1" />
            <path d="M10 9.5V4a2 2 0 0 0-4 0v10" />
            <path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
          </svg>
        </span>
      )}
    </div>
  );
}

function Face({ z, back = false }: { z: number; back?: boolean }) {
  const engrave = (href: string) => (
    <>
      <text fontSize="8.4" fontWeight="800" letterSpacing="2.4" dominantBaseline="central" fill="rgba(255,255,255,0.55)" transform="translate(0.5 0.5)" style={{ fontFamily: "var(--font-wordmark-web), sans-serif" }}>
        <textPath href={href} startOffset="6">{ENGRAVING}</textPath>
      </text>
      <text fontSize="8.4" fontWeight="800" letterSpacing="2.4" dominantBaseline="central" fill="rgba(20,20,20,0.72)" style={{ fontFamily: "var(--font-wordmark-web), sans-serif" }}>
        <textPath href={href} startOffset="6">{ENGRAVING}</textPath>
      </text>
    </>
  );
  return (
    <svg viewBox="0 0 200 100" className="absolute inset-0 h-full w-full overflow-visible" style={{ transform: `${back ? "rotateY(180deg) " : ""}translateZ(${z}px)`, backfaceVisibility: "hidden" }}>
      <path d={BACK} fill="none" stroke="url(#hero-inf-chrome)" strokeWidth={WIDTH} strokeLinecap="round" />
      {engrave("#hero-inf-back")}
      {/* dark seam where the front sweep passes over the back one */}
      <path d={FRONT} fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth={WIDTH + 3} strokeLinecap="round" />
      <path d={FRONT} fill="none" stroke="url(#hero-inf-chrome)" strokeWidth={WIDTH} strokeLinecap="round" />
      {engrave("#hero-inf-front")}
    </svg>
  );
}

/** A flat plate on the outer end of each loop, facing sideways: shiny chrome with "JEEVA" on it, seen as the ribbon turns. */
function SideLabel({ depth, side }: { depth: number; side: "left" | "right" }) {
  // The loops end at x = 14 and x = 186 of the 200-wide box: 7% and 93% across.
  return (
    <div className="absolute top-1/2 flex items-center justify-center overflow-hidden rounded-[3px]" style={{
      left: side === "left" ? "6.6%" : "93.4%",
      width: `${depth}px`,
      height: "30%",
      transform: `translate(-50%, -50%) rotateY(${side === "left" ? -90 : 90}deg)`,
      background: "linear-gradient(180deg, #F5F5F5 0%, #9A9A9A 38%, #FFFFFF 52%, #6E6E6E 100%)",
      boxShadow: "inset 0 0 0 0.5px rgba(255,255,255,0.8)",
    }}>
      <span className="jeeva-wordmark text-[6px] leading-none tracking-[0.08em] text-[#1A1A1A]" style={{ writingMode: "vertical-rl" }}>JEEVA</span>
    </div>
  );
}
