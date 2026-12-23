"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { sizedImage } from "@/lib/media-paths";

export type FlightStart = { left: number; top: number; width: number; height: number };

/** Event the header listens to: bumps the bag badge after the photo lands. */
export const CART_UPDATED_EVENT = "jeeva:cart-updated";

/**
 * After "Add to bag": the product's own photo lifts off the page and flies, along an arc, into the bag
 * icon in the header; the icon catches it (a small bounce) and its count goes up. The shopper stays on
 * the page. Honors reduced-motion settings (no flight, the count still updates).
 */
export default function AddToBagAnimation({ imageUrl, start, quantity, onDone }: {
  imageUrl: string | null;
  start: FlightStart | null;
  quantity: number;
  onDone: () => void;
}) {
  const flyRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted) return;
    const finish = () => { window.dispatchEvent(new CustomEvent(CART_UPDATED_EVENT, { detail: { added: quantity } })); onDone(); };
    const fly = flyRef.current;
    // The visible header bag icon (desktop and mobile headers each have one).
    const icon = [...document.querySelectorAll<HTMLElement>("[data-cart-icon]")].find((el) => el.getBoundingClientRect().width > 0);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fly || reduced) { finish(); return; }

    const target = icon?.getBoundingClientRect() ?? { left: window.innerWidth - 56, top: 16, width: 40, height: 40 };
    const src = start ?? { left: window.innerWidth / 2 - 80, top: window.innerHeight * 0.35, width: 160, height: 200 };
    const w = Math.min(src.width, 420);
    const h = Math.min(src.height, 525);
    fly.style.width = `${w}px`;
    fly.style.height = `${h}px`;
    const endScale = Math.max(0.06, 30 / w);
    const endX = target.left + target.width / 2 - (w * endScale) / 2;
    const endY = target.top + target.height / 2 - (h * endScale) / 2;
    // Arc: rise a little above the straight line, like something tossed into a bag.
    const midX = src.left + (endX - src.left) * 0.55;
    const midY = Math.max(64, Math.min(src.top, endY) - Math.min(140, 60 + Math.abs(src.top - endY) * 0.25));
    const at = (x: number, y: number, s: number, r: number) => `translate(${x}px, ${y}px) scale(${s}) rotate(${r}deg)`;

    const running: Animation[] = [];
    const lift = fly.animate(
      [{ transform: at(src.left, src.top, 1, 0), boxShadow: "0 0 0 rgba(0,0,0,0)", opacity: 1 }, { transform: at(src.left, src.top - 8, 1.02, -1), boxShadow: "0 28px 50px -18px rgba(0,0,0,.45)", opacity: 1 }],
      { duration: 180, easing: "ease-out", fill: "forwards" },
    );
    running.push(lift);
    lift.onfinish = () => {
      const flight = fly.animate(
        [
          { transform: at(src.left, src.top - 8, 1.02, -1), opacity: 1, borderRadius: "2px" },
          { transform: at(midX, midY, Math.max(endScale, 0.42), -10), opacity: 1, borderRadius: "6px", offset: 0.5 },
          { transform: at(endX, endY, endScale, 8), opacity: 0.9, borderRadius: "40px" },
        ],
        { duration: 780, easing: "cubic-bezier(.5,.05,.35,1)", fill: "forwards" },
      );
      running.push(flight);
      flight.onfinish = () => {
        // Into the bag: the photo vanishes inside and the icon catches it.
        const into = fly.animate([{ opacity: 0.9, transform: at(endX, endY, endScale, 8) }, { opacity: 0, transform: at(endX, endY + 6, endScale * 0.5, 0) }], { duration: 160, fill: "forwards" });
        running.push(into);
        if (icon) running.push(icon.animate([{ transform: "scale(1)" }, { transform: "scale(1.22) rotate(-8deg)" }, { transform: "scale(.94) rotate(4deg)" }, { transform: "scale(1)" }], { duration: 460, easing: "ease-out" }));
        into.onfinish = finish;
      };
    };
    return () => running.forEach((a) => a.cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  if (!mounted) return null;
  return createPortal(
    <div ref={flyRef} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 z-[100] overflow-hidden bg-[#eeeae2]" style={{ transformOrigin: "0 0", transform: "translate(-9999px,-9999px)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {imageUrl ? <img src={sizedImage(imageUrl) ?? imageUrl} alt="" className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center font-serif text-4xl text-[#9a7b46]">J</span>}
    </div>,
    document.body,
  );
}
