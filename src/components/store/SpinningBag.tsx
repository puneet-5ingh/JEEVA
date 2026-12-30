"use client";

import JeevaLogo from "@/components/store/JeevaLogo";
import PaperBagGL from "@/components/store/PaperBagGL";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";

/**
 * A light ivory paper 3D shopping bag (gold foil logo, rope handles, gusset folds) that turns once every 14 seconds. Drag it to spin it by hand; on release it
 * eases back to its own speed. Pure CSS 3D (no library); paused for reduced-motion users.
 */
/** The footer bag: a WebGL paper bag, or the CSS bag below where WebGL is not available. */
export default function SpinningBag() {
  const [webgl, setWebgl] = useState(true);
  const fail = useCallback(() => setWebgl(false), []);
  return webgl ? <PaperBagGL onFail={fail} /> : <CssBag />;
}

function CssBag() {
  const bag = useRef<HTMLDivElement>(null);
  // Front, right side, back, left side: each face gets brighter as it turns towards the light.
  const faces = useRef<(HTMLDivElement | null)[]>([]);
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
      // Light from the front-left: a face pointing at it is bright, one turned away falls into soft shade.
      [0, 90, 180, 270].forEach((normal, index) => {
        const el = faces.current[index];
        if (!el) return;
        const facing = Math.cos(((s.angle + normal + 28) * Math.PI) / 180);
        el.style.filter = `brightness(${(0.74 + 0.3 * Math.max(0, facing)).toFixed(3)})`;
      });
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

  const solid = { backfaceVisibility: "hidden" as const, WebkitBackfaceVisibility: "hidden" as const };
  // Light ivory paper: a fine vertical grain over soft daylight shading.
  const fibre = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 0.45 0 0 0 0 0.36 0 0 0 0 0.22 0 0 0 0.09 0'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)'/%3E%3C/svg%3E\")";
  const grain = `${fibre}, repeating-linear-gradient(90deg, rgba(120,96,60,0.025) 0px, rgba(120,96,60,0.025) 1px, transparent 1px, transparent 4px)`;
  const face = "absolute inset-0 overflow-hidden rounded-[2px]";
  const panel = (shade: string) => ({ ...solid, background: `${grain}, ${shade}`, boxShadow: "inset 0 0 0 1px rgba(181,142,79,0.28)" });
  // Turned-down top cuff with the fold shadow under it, and two brass eyelets for the rope.
  const cuff = (
    <>
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[13px] bg-gradient-to-b from-[#FFFDF8] to-[#EFE6D4]" />
      <span aria-hidden="true" className="absolute inset-x-0 top-[13px] h-[5px] bg-gradient-to-b from-[rgba(120,92,52,0.22)] to-transparent" />
      {/* the paper thickness at the folded top edge */}
      <span aria-hidden="true" className="absolute inset-x-0 top-0 h-px bg-white/90" />
    </>
  );
  const brand = (
    <span className="absolute inset-x-0 top-[48px] flex flex-col items-center">
      <span className="jeeva-bag-foil"><JeevaLogo className="text-[12px]" /></span>
      <span aria-hidden="true" className="mt-1.5 h-px w-8 bg-gradient-to-r from-transparent via-[#B58E4F] to-transparent" />
      <span className="mt-1.5 text-[5px] uppercase tracking-[0.42em] text-[#9A7B46]">Made to be yours</span>
    </span>
  );
  // Twisted cream rope: a thick stroke with a fine dash on top reads as twisted cord.
  // Twisted paper cord, like a real boutique bag: a cream twist with a darker spiral; its ends sit inside the bag.
  const rope = (z: number, tone: string) => (
    <svg aria-hidden="true" viewBox="0 0 44 40" className="absolute left-1/2 top-[-27px] h-[40px] w-[44px] -ml-[22px] overflow-visible" style={{ transform: `translateZ(${z}px)` }}>
      <path d="M8 40 C7 8, 37 8, 36 40" fill="none" stroke="rgba(60,44,22,0.18)" strokeWidth="3.6" strokeLinecap="round" transform="translate(0.6 0.8)" />
      <path d="M8 40 C7 8, 37 8, 36 40" fill="none" stroke={tone} strokeWidth="3" strokeLinecap="round" />
      <path d="M8 40 C7 8, 37 8, 36 40" fill="none" stroke="rgba(130,100,58,0.55)" strokeWidth="3" strokeDasharray="0.9 1.8" />
      <path d="M8 40 C7 8, 37 8, 36 40" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth="0.8" strokeDasharray="0.9 1.8" strokeDashoffset="1.3" transform="translate(-0.5 -0.4)" />
    </svg>
  );
  // Side gusset: folded in down the middle, with the V fold near the bottom like a real paper bag.
  const gusset = (flip: boolean) => ({
    ...solid,
    left: "21px",
    transform: `rotateY(${flip ? -90 : 90}deg) translateZ(46px)`,
    background: [
      "linear-gradient(to top, rgba(110,84,48,0.20) 0%, transparent 18%)",
      "linear-gradient(135deg, transparent 47%, rgba(110,84,48,0.22) 50%, transparent 53%) bottom left / 50% 26% no-repeat",
      "linear-gradient(225deg, transparent 47%, rgba(110,84,48,0.22) 50%, transparent 53%) bottom right / 50% 26% no-repeat",
      grain,
      flip
        ? "linear-gradient(90deg,#E6DCC8 0%,#D8CBB2 49%,#C9BA9E 50%,#E1D6C1 100%)"
        : "linear-gradient(90deg,#EFE7D7 0%,#DCD0B8 49%,#CDBFA4 50%,#E9DFCD 100%)",
    ].join(", "),
    boxShadow: "inset 0 0 0 1px rgba(181,142,79,0.22)",
  });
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
        {/* A real box, 92 wide, 112 tall, 50 deep, in light ivory paper with gold foil. Every face hides its back
            (with the Safari name too), so the bag reads as solid from every side. */}
        {/* soft white and champagne tissue peeking out of the top */}
        <span aria-hidden="true" className="absolute left-[14px] top-[-14px] h-[26px] w-[34px] origin-bottom rounded-t-[4px] bg-gradient-to-b from-[#FFFFFF] to-[#EDE3CF]" style={{ transform: "translateZ(6px) rotate(-14deg)", boxShadow: "inset 0 0 0 1px rgba(181,142,79,0.2)" }} />
        <span aria-hidden="true" className="absolute right-[12px] top-[-18px] h-[30px] w-[36px] origin-bottom rounded-t-[4px] bg-gradient-to-b from-[#F3E3C3] to-[#D9BD8D]" style={{ transform: "translateZ(-6px) rotate(12deg)" }} />
        {/* front */}
        <div ref={(el) => { faces.current[0] = el; }} className={face} style={{ ...panel("linear-gradient(160deg,#FFFDF8 0%,#F6F0E3 50%,#E9DFCB 100%)"), transform: "translateZ(25px)" }}>
          {cuff}
          {brand}
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[16px] bg-gradient-to-t from-[rgba(110,84,48,0.12)] to-transparent" />
          <span aria-hidden="true" className="jeeva-bag-sheen absolute inset-0 overflow-hidden" />
        </div>
        {/* back */}
        <div ref={(el) => { faces.current[2] = el; }} className={face} style={{ ...panel("linear-gradient(200deg,#F7F1E5 0%,#ECE3D1 55%,#DED2BA 100%)"), transform: "rotateY(180deg) translateZ(25px)" }}>
          {cuff}
          {brand}
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[16px] bg-gradient-to-t from-[rgba(110,84,48,0.14)] to-transparent" />
        </div>
        {/* sides */}
        <div ref={(el) => { faces.current[1] = el; }} className="absolute top-0 h-full w-[50px] rounded-[2px]" style={gusset(false)}>
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[13px] bg-gradient-to-b from-[#F7F0E2] to-[#E2D6BF]" />
          <span aria-hidden="true" className="absolute inset-x-0 top-[13px] h-[4px] bg-gradient-to-b from-[rgba(110,84,48,0.2)] to-transparent" />
        </div>
        <div ref={(el) => { faces.current[3] = el; }} className="absolute top-0 h-full w-[50px] rounded-[2px]" style={gusset(true)}>
          <span aria-hidden="true" className="absolute inset-x-0 top-0 h-[13px] bg-gradient-to-b from-[#F1E9DA] to-[#DACDB4]" />
          <span aria-hidden="true" className="absolute inset-x-0 top-[13px] h-[4px] bg-gradient-to-b from-[rgba(110,84,48,0.2)] to-transparent" />
        </div>
        {/* bottom */}
        <div className="absolute left-0 w-full rounded-[2px] bg-[#CFC2A8]" style={{ ...solid, height: "50px", top: "87px", transform: "rotateX(-90deg)" }} />
        {/* open top: the inside of the bag, seen from above */}
        <div className="absolute left-0 w-full" style={{ height: "50px", top: "-25px", transform: "rotateX(90deg)", background: "radial-gradient(ellipse at 50% 50%,#BFAF92 0%,#E8DECB 80%)" }} />
        {/* cream rope handles, one on each panel */}
        {rope(22, "#C9A672")}
        {rope(-22, "#AD8A55")}
      </div>
      {/* contact shadow under the bag and a softer pool around it */}
      <span aria-hidden="true" className="absolute bottom-[6px] left-1/2 h-[10px] w-[86px] -translate-x-1/2 rounded-[50%] bg-black/55 blur-[5px]" />
      <span aria-hidden="true" className="absolute bottom-0 left-1/2 h-5 w-32 -translate-x-1/2 rounded-[50%] bg-[#D4AF72]/15 blur-[10px]" />
    </div>
  );
}
