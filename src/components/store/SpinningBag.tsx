"use client";

import JeevaLogo from "@/components/store/JeevaLogo";
import { useEffect, useRef, type CSSProperties, type PointerEvent } from "react";

/**
 * A white 3D shopping bag that turns once every 14 seconds. Drag it to spin it by hand; on release it
 * eases back to its own speed. Pure CSS 3D (no library); paused for reduced-motion users.
 */
export default function SpinningBag() {
  const bag = useRef<HTMLDivElement>(null);
  const state = useRef({ angle: -24, velocity: -360 / 14, dragging: false, lastX: 0, lastT: 0 });

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Negative = clockwise when seen from above.
    const base = reduced ? 0 : -360 / 14;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = state.current;
      if (!s.dragging) {
        s.velocity += (base - s.velocity) * Math.min(1, dt * 1.6);
        s.angle += s.velocity * dt;
      }
      if (bag.current) bag.current.style.transform = `rotateX(-14deg) rotateY(${s.angle}deg)`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  const down = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    Object.assign(state.current, { dragging: true, lastX: event.clientX, lastT: performance.now(), velocity: 0 });
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const s = state.current;
    if (!s.dragging) return;
    const now = performance.now();
    const dx = event.clientX - s.lastX;
    s.angle += dx * 0.6;
    s.velocity = (dx * 0.6) / Math.max(0.016, (now - s.lastT) / 1000);
    s.lastX = event.clientX;
    s.lastT = now;
  };
  const up = () => { state.current.dragging = false; };

  const face = "absolute inset-0 overflow-hidden rounded-[3px] border border-[#D4AF72]/25";
  const solid = { backfaceVisibility: "hidden" as const, WebkitBackfaceVisibility: "hidden" as const };
  return (
    <div
      role="img"
      aria-label="JEEVA shopping bag, drag to turn"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      className="relative mx-auto h-[170px] w-[150px] cursor-grab touch-pan-y select-none active:cursor-grabbing"
      style={{ perspective: "700px" }}
    >
      <div ref={bag} className="absolute left-1/2 top-[38px] h-[112px] w-[92px] -ml-[46px]" style={{ transformStyle: "preserve-3d", WebkitTransformStyle: "preserve-3d" } as CSSProperties}>
        {/* A real box: 92 wide, 112 tall, 50 deep, in matte onyx with gold foil. Every face hides its back (with the
            Safari name too), so the bag reads as solid from every side. */}
        {/* champagne tissue peeking out of the top */}
        <span aria-hidden="true" className="absolute left-[14px] top-[-14px] h-[26px] w-[34px] origin-bottom rotate-[-14deg] rounded-t-[3px] bg-gradient-to-b from-[#F3E3C3] to-[#D9BD8D]" style={{ transform: "translateZ(6px) rotate(-14deg)" }} />
        <span aria-hidden="true" className="absolute right-[12px] top-[-18px] h-[30px] w-[36px] origin-bottom rounded-t-[3px] bg-gradient-to-b from-[#F7EAD0] to-[#C8A875]" style={{ transform: "translateZ(-6px) rotate(12deg)" }} />
        {/* front */}
        <div className={face} style={{ ...solid, transform: "translateZ(25px)", background: "linear-gradient(160deg,#24211C 0%,#141310 55%,#0B0A09 100%)" }}>
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[11px] border-b border-[#D4AF72]/60 bg-gradient-to-b from-[#2E2A23] to-[#191713]" />
          <span className="absolute inset-x-0 top-[46px] flex flex-col items-center"><span className="jeeva-bag-foil"><JeevaLogo className="text-[12px]" tone="light" /></span><span className="mt-1.5 text-[5px] uppercase tracking-[0.42em] text-[#D4AF72]/80">Made to be yours</span></span>
          <span aria-hidden="true" className="jeeva-bag-sheen absolute inset-0 overflow-hidden" />
        </div>
        {/* back */}
        <div className={face} style={{ ...solid, transform: "rotateY(180deg) translateZ(25px)", background: "linear-gradient(200deg,#211E19 0%,#12110E 60%,#0B0A09 100%)" }}>
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[11px] border-b border-[#D4AF72]/60 bg-gradient-to-b from-[#2E2A23] to-[#191713]" />
          <span className="absolute inset-x-0 top-[46px] flex flex-col items-center"><span className="jeeva-bag-foil"><JeevaLogo className="text-[12px]" tone="light" /></span><span className="mt-1.5 text-[5px] uppercase tracking-[0.42em] text-[#D4AF72]/80">Made to be yours</span></span>
        </div>
        {/* sides, with the gusset fold down the middle */}
        <div className="absolute top-0 h-full w-[50px] rounded-[2px] border border-[#D4AF72]/20" style={{ ...solid, left: "21px", transform: "rotateY(90deg) translateZ(46px)", background: "linear-gradient(90deg,#1E1B17 0%,#0F0E0C 48%,#070706 50%,#16140F 100%)" }} />
        <div className="absolute top-0 h-full w-[50px] rounded-[2px] border border-[#D4AF72]/20" style={{ ...solid, left: "21px", transform: "rotateY(-90deg) translateZ(46px)", background: "linear-gradient(90deg,#16140F 0%,#070706 50%,#0F0E0C 52%,#221F1A 100%)" }} />
        {/* bottom */}
        <div className="absolute left-0 w-full rounded-[2px] bg-[#070706]" style={{ ...solid, height: "50px", top: "87px", transform: "rotateX(-90deg)" }} />
        {/* open top: the inside of the bag, seen from above */}
        <div className="absolute left-0 w-full" style={{ height: "50px", top: "-25px", transform: "rotateX(90deg)", background: "radial-gradient(ellipse at 50% 50%,#3A332A 0%,#14120F 75%)" }} />
        {/* gold rope handles, one on each panel */}
        <span aria-hidden="true" className="absolute left-1/2 top-[-28px] h-[36px] w-[40px] -ml-[20px] rounded-t-full border-[3px] border-b-0 border-[#D4AF72] shadow-[inset_0_1px_0_rgba(255,240,200,0.6)]" style={{ transform: "translateZ(22px)" }} />
        <span aria-hidden="true" className="absolute left-1/2 top-[-28px] h-[36px] w-[40px] -ml-[20px] rounded-t-full border-[3px] border-b-0 border-[#B58E4F]" style={{ transform: "translateZ(-22px)" }} />
      </div>
      <span aria-hidden="true" className="absolute bottom-1 left-1/2 h-3 w-24 -translate-x-1/2 rounded-[50%] bg-black/10 blur-[6px]" />
    </div>
  );
}
