"use client";

import JeevaLogo from "@/components/store/JeevaLogo";
import { useEffect, useRef, type PointerEvent } from "react";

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

  const face = "absolute inset-0 rounded-[3px] border border-black/[0.06]";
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
      <div ref={bag} className="absolute left-1/2 top-[38px] h-[112px] w-[92px] -ml-[46px]" style={{ transformStyle: "preserve-3d" }}>
        {/* front and back */}
        <div className={face} style={{ transform: "translateZ(19px)", background: "linear-gradient(160deg,#FFFFFF 0%,#F2F2F2 60%,#E6E6E6 100%)", backfaceVisibility: "hidden" }}>
          <span className="absolute inset-x-0 top-[45px] flex justify-center text-[11px] text-[#0A0A0A]"><JeevaLogo /></span>
        </div>
        <div className={face} style={{ transform: "rotateY(180deg) translateZ(19px)", background: "linear-gradient(200deg,#FAFAFA,#E4E4E4)", backfaceVisibility: "hidden" }}>
          <span className="absolute inset-x-0 top-[45px] flex justify-center text-[11px] text-[#0A0A0A]"><JeevaLogo /></span>
        </div>
        {/* sides */}
        <div className="absolute top-0 h-full w-[38px] rounded-[2px] border border-black/[0.06]" style={{ left: "27px", transform: "rotateY(90deg) translateZ(46px)", background: "linear-gradient(90deg,#EDEDED,#DADADA)" }} />
        <div className="absolute top-0 h-full w-[38px] rounded-[2px] border border-black/[0.06]" style={{ left: "27px", transform: "rotateY(-90deg) translateZ(46px)", background: "linear-gradient(90deg,#DADADA,#F0F0F0)" }} />
        {/* bottom */}
        <div className="absolute left-0 w-full rounded-[2px] bg-[#D4D4D4]" style={{ height: "38px", top: "93px", transform: "rotateX(90deg) translateZ(0px)" }} />
        {/* handles */}
        <span aria-hidden="true" className="absolute left-1/2 top-[-26px] h-[34px] w-[38px] -ml-[19px] rounded-t-full border-[2.5px] border-b-0 border-[#0A0A0A]" style={{ transform: "translateZ(14px)" }} />
        <span aria-hidden="true" className="absolute left-1/2 top-[-26px] h-[34px] w-[38px] -ml-[19px] rounded-t-full border-[2.5px] border-b-0 border-[#333333]" style={{ transform: "translateZ(-14px)" }} />
      </div>
      <span aria-hidden="true" className="absolute bottom-1 left-1/2 h-3 w-24 -translate-x-1/2 rounded-[50%] bg-black/10 blur-[6px]" />
    </div>
  );
}
