"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";

/**
 * Home hero atmosphere: slow drifting gold light, a fine film grain and floating gold dust.
 * Pauses when the hero is off screen and stays still for people who ask for reduced motion.
 */
export function HeroAmbience({ dark, glow = true }: { dark: boolean; glow?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    const ctx: CanvasRenderingContext2D = context;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const count = window.innerWidth < 768 ? 16 : 38;
    const colour = dark ? "231,207,159" : "154,123,70";
    type Speck = { x: number; y: number; r: number; vx: number; vy: number; a: number; tw: number };
    let width = 0;
    let height = 0;
    let specks: Speck[] = [];
    let frame = 0;

    const spawn = (anywhere: boolean): Speck => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : height + 8,
      r: 0.6 + Math.random() * 1.7,
      vx: (Math.random() - 0.5) * 0.12,
      vy: -(0.06 + Math.random() * 0.22),
      a: 0.2 + Math.random() * 0.55,
      tw: Math.random() * Math.PI * 2,
    });

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      specks = Array.from({ length: count }, () => spawn(true));
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const s of specks) {
        s.x += s.vx;
        s.y += s.vy;
        s.tw += 0.018;
        if (s.y < -8 || s.x < -8 || s.x > width + 8) Object.assign(s, spawn(false));
        const alpha = s.a * (0.55 + 0.45 * Math.sin(s.tw));
        const glow = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 3.2);
        glow.addColorStop(0, `rgba(${colour},${alpha.toFixed(3)})`);
        glow.addColorStop(1, `rgba(${colour},0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r * 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      frame = window.requestAnimationFrame(draw);
    };

    const start = () => { if (!frame) frame = window.requestAnimationFrame(draw); };
    const stop = () => { window.cancelAnimationFrame(frame); frame = 0; };

    resize();
    const sizeWatch = new ResizeObserver(resize);
    sizeWatch.observe(canvas);
    const viewWatch = new IntersectionObserver(([entry]) => (entry?.isIntersecting ? start() : stop()));
    viewWatch.observe(canvas);
    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      sizeWatch.disconnect();
      viewWatch.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [dark]);

  return (
    <>
      {glow && (
        <div aria-hidden="true" data-theme={dark ? "dark" : "ivory"} className="jeeva-hero-aurora pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          <span className="jeeva-aurora-a" />
          <span className="jeeva-aurora-b" />
        </div>
      )}
      <div aria-hidden="true" className="jeeva-hero-grain pointer-events-none absolute inset-0 -z-10" />
      <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 h-full w-full" />
    </>
  );
}

/** The hero card leans gently toward the mouse, with a soft gold glare where the pointer is. */
export function HeroTiltCard({ children }: { children: ReactNode }) {
  const cardRef = useRef<HTMLDivElement>(null);

  function move(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width;
    const py = (event.clientY - rect.top) / rect.height;
    card.style.setProperty("--rx", `${((0.5 - py) * 9).toFixed(2)}deg`);
    card.style.setProperty("--ry", `${((px - 0.5) * 11).toFixed(2)}deg`);
    card.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
    card.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
  }

  function leave() {
    const card = cardRef.current;
    if (!card) return;
    card.style.setProperty("--rx", "0deg");
    card.style.setProperty("--ry", "0deg");
  }

  return (
    <div className="jeeva-hero-float [perspective:1200px]">
      <div ref={cardRef} onPointerMove={move} onPointerLeave={leave} className="jeeva-tilt relative">
        {children}
        <span aria-hidden="true" className="jeeva-tilt-glare" />
      </div>
    </div>
  );
}

/** "Scroll" cue at the bottom of the hero: a gold light travels down a fine line. */
export function HeroScrollCue({ dark }: { dark: boolean }) {
  const cueRef = useRef<HTMLButtonElement>(null);
  function go() {
    const hero = cueRef.current?.closest("section");
    if (!hero) return;
    window.scrollTo({ top: hero.getBoundingClientRect().bottom + window.scrollY - 72, behavior: "smooth" });
  }
  return (
    <button
      ref={cueRef}
      type="button"
      onClick={go}
      aria-label="Scroll to explore"
      className={`absolute bottom-7 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-3 text-[9px] uppercase tracking-[0.34em] transition lg:flex ${dark ? "text-ivory/45 hover:text-gold" : "text-onyx/45 hover:text-gold-deep"}`}
    >
      <span>Scroll</span>
      <span aria-hidden="true" className="jeeva-scroll-line relative block h-11 w-px overflow-hidden bg-gold/25" />
    </button>
  );
}
