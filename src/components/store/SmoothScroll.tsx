"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/*
 * Gentle inertial scrolling for mouse wheels on the storefront (desktop only). The page still scrolls
 * natively; wheel steps are eased toward their target so motion glides instead of jumping. Touch,
 * trackpad-like fine deltas, keyboard, inner scroll areas (menus, chat, filters) and reduced motion
 * are left alone. Admin and seller panels keep plain scrolling.
 */
export default function SmoothScroll() {
  const pathname = usePathname();
  const enabled = !pathname.startsWith("/admin") && !pathname.startsWith("/seller");

  useEffect(() => {
    if (!enabled) return;
    if (!window.matchMedia("(pointer: fine)").matches) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let target = window.scrollY;
    let current = window.scrollY;
    let frame = 0;
    let gliding = false;
    const ease = 0.12;

    const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;

    const tick = () => {
      current += (target - current) * ease;
      if (Math.abs(target - current) < 0.5) current = target;
      window.scrollTo({ top: current, behavior: "instant" as ScrollBehavior });
      if (current !== target) frame = requestAnimationFrame(tick);
      else { gliding = false; frame = 0; }
    };

    // Does something inside the pointer's path scroll on its own (menu, chat, filters, tables)?
    const innerScroller = (start: EventTarget | null, dy: number) => {
      let el = start instanceof Element ? start : null;
      while (el && el !== document.body && el !== document.documentElement) {
        const cs = getComputedStyle(el);
        if (/(auto|scroll)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
          if ((dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) || (dy < 0 && el.scrollTop > 0)) return true;
        }
        if (cs.position === "fixed") return true; // overlays manage their own scroll
        el = el.parentElement;
      }
      return false;
    };

    const onWheel = (e: WheelEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      // Trackpads already send smooth, small deltas: let them through untouched.
      const line = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? window.innerHeight : 1;
      const dy = e.deltaY * line;
      if (e.deltaMode === 0 && Math.abs(dy) < 50 && !gliding) return;
      if (document.body.style.overflow === "hidden" || innerScroller(e.target, dy)) return;
      e.preventDefault();
      if (!gliding) { target = window.scrollY; current = window.scrollY; }
      target = Math.max(0, Math.min(maxScroll(), target + dy * 1.05));
      if (!gliding) { gliding = true; frame = requestAnimationFrame(tick); }
    };

    // Any other scroll source (keyboard, scrollbar drag, anchor jump) resyncs the glide.
    const onScroll = () => { if (!gliding) { target = window.scrollY; current = window.scrollY; } };
    const stop = () => { if (gliding) { cancelAnimationFrame(frame); gliding = false; target = current = window.scrollY; } };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", stop);
    window.addEventListener("pointerdown", stop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", stop);
      window.removeEventListener("pointerdown", stop);
    };
  }, [enabled, pathname]);

  return null;
}
