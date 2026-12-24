"use client";

import { useEffect, useRef } from "react";

/**
 * The JEEVA medallion: a polished silver coin with a raised J and an engraved rim, built in pure CSS 3D
 * (stacked discs for real thickness, no library). It sways slowly, leans toward the pointer and settles
 * back. Still for reduced-motion users. Decorative only.
 */
export default function HeroMedallion({ dark }: { dark: boolean }) {
  const coin = useRef<HTMLDivElement>(null);
  const shine = useRef<HTMLDivElement>(null);
  const tilt = useRef({ x: 0, y: 0, tx: 0, ty: 0 });

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = 0;
    let last = performance.now();
    const onMove = (e: PointerEvent) => {
      tilt.current.tx = (e.clientY / window.innerHeight - 0.5) * -18;
      tilt.current.ty = (e.clientX / window.innerWidth - 0.5) * 26;
    };
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = tilt.current;
      t.x += (t.tx - t.x) * Math.min(1, dt * 3);
      t.y += (t.ty - t.y) * Math.min(1, dt * 3);
      // A slow sway (about ±38°, 9 s) so the face always shows; the pointer adds a gentle lean.
      const sway = reduced ? -18 : Math.sin(((now - start) / 9000) * Math.PI * 2) * 38;
      const turn = sway + t.y;
      if (coin.current) coin.current.style.transform = `rotateX(${8 + t.x}deg) rotateY(${turn}deg)`;
      // Light stays put while the coin turns, so the sheen slides across the face.
      if (shine.current) shine.current.style.backgroundPosition = `${50 + Math.sin((turn * Math.PI) / 180) * 60}% 50%`;
      frame = requestAnimationFrame(tick);
    };
    if (!reduced) window.addEventListener("pointermove", onMove, { passive: true });
    frame = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("pointermove", onMove); };
  }, []);

  const layers = Array.from({ length: 18 }, (_, i) => i);
  const half = 9; // px of thickness either side

  return (
    <div aria-hidden="true" className="jeeva-medallion relative mx-auto aspect-square w-[min(62vw,240px)] sm:w-[300px] lg:w-[360px]" style={{ perspective: "1100px" }}>
      {/* soft floor shadow */}
      <div className="jeeva-medallion-shadow absolute -bottom-6 left-1/2 h-8 w-3/4 -translate-x-1/2 rounded-[50%] blur-xl" style={{ background: dark ? "rgba(0,0,0,0.65)" : "rgba(0,0,0,0.28)" }} />
      <div className="jeeva-medallion-float absolute inset-0">
        <div ref={coin} className="absolute inset-0" style={{ transformStyle: "preserve-3d" }}>
          {/* rim: stacked discs give the coin a real edge as it turns */}
          {layers.map((i) => (
            <div key={i} className="absolute inset-0 rounded-full" style={{
              transform: `translateZ(${-half + (i * (2 * half)) / (layers.length - 1)}px)`,
              background: i % 3 === 0 ? "linear-gradient(90deg,#5E5E5E,#D9D9D9 45%,#7A7A7A)" : "linear-gradient(90deg,#4A4A4A,#BDBDBD 45%,#6A6A6A)",
            }} />
          ))}
          <Face z={half} />
          <Face z={-half} back />
          <div ref={shine} className="pointer-events-none absolute inset-0 rounded-full mix-blend-soft-light" style={{
            transform: `translateZ(${half + 0.6}px)`,
            backgroundImage: "linear-gradient(105deg, transparent 30%, rgba(255,255,255,0.85) 46%, rgba(255,255,255,0.15) 54%, transparent 70%)",
            backgroundSize: "250% 100%",
            backfaceVisibility: "hidden",
          }} />
        </div>
      </div>
    </div>
  );
}

function Face({ z, back = false }: { z: number; back?: boolean }) {
  const text = "JEEVA · QUIET LUXURY · MADE FOR INDIA · ";
  return (
    <div className="absolute inset-0 overflow-hidden rounded-full" style={{
      transform: `${back ? "rotateY(180deg) " : ""}translateZ(${Math.abs(z)}px)`,
      backfaceVisibility: "hidden",
      background: "radial-gradient(circle at 32% 28%, #FFFFFF 0%, #E9E9E9 22%, #BDBDBD 48%, #8E8E8E 72%, #CFCFCF 100%)",
      boxShadow: "inset 0 0 0 2px rgba(255,255,255,0.7), inset 0 0 0 10px rgba(0,0,0,0.06), inset 0 -14px 30px rgba(0,0,0,0.25), inset 0 14px 30px rgba(255,255,255,0.55)",
    }}>
      <svg viewBox="0 0 200 200" className="absolute inset-0 h-full w-full">
        <defs>
          <path id={back ? "rim-b" : "rim-f"} d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
          <radialGradient id={back ? "j-b" : "j-f"} cx="40%" cy="30%" r="80%">
            <stop offset="0%" stopColor="#2B2B2B" /><stop offset="60%" stopColor="#0A0A0A" /><stop offset="100%" stopColor="#3A3A3A" />
          </radialGradient>
        </defs>
        {/* engraved rings */}
        <circle cx="100" cy="100" r="92" fill="none" stroke="rgba(0,0,0,0.28)" strokeWidth="0.8" />
        <circle cx="100" cy="100" r="66" fill="none" stroke="rgba(0,0,0,0.3)" strokeWidth="0.8" />
        <circle cx="100" cy="100" r="65" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="0.6" />
        {Array.from({ length: 72 }, (_, i) => {
          const a = (i * 5 * Math.PI) / 180;
          const r = (n: number) => Math.round(n * 100) / 100; // same text on server and browser
          return <line key={i} x1={r(100 + Math.cos(a) * 88)} y1={r(100 + Math.sin(a) * 88)} x2={r(100 + Math.cos(a) * 91)} y2={r(100 + Math.sin(a) * 91)} stroke="rgba(0,0,0,0.25)" strokeWidth="0.6" />;
        })}
        <text fontFamily="var(--font-sans-web), sans-serif" fontSize="8.6" letterSpacing="3.2" fill="rgba(10,10,10,0.72)">
          <textPath href={`#${back ? "rim-b" : "rim-f"}`}>{text}</textPath>
        </text>
        {back ? (
          <text x="100" y="108" textAnchor="middle" fontFamily="var(--font-wordmark-web), sans-serif" fontWeight="800" fontSize="22" letterSpacing="4" fill={`url(#j-b)`}>JEEVA</text>
        ) : (
          <>
            {/* raised J: a light edge and a shadow edge around the dark letter */}
            <text x="101.5" y="128" textAnchor="middle" fontFamily="var(--font-display-web, 'Cormorant Garamond'), serif" fontSize="92" fill="rgba(255,255,255,0.85)">J</text>
            <text x="98.5" y="131" textAnchor="middle" fontFamily="var(--font-display-web, 'Cormorant Garamond'), serif" fontSize="92" fill="rgba(0,0,0,0.35)">J</text>
            <text x="100" y="129.5" textAnchor="middle" fontFamily="var(--font-display-web, 'Cormorant Garamond'), serif" fontSize="92" fill={`url(#j-f)`}>J</text>
          </>
        )}
      </svg>
    </div>
  );
}
