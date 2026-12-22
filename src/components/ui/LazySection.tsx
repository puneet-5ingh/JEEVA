"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Mounts its children only when the shopper scrolls near them, so below-the-fold sections do not load
 * (or fetch their data) with the first screen. Once shown they stay mounted: scrolling back never reloads them.
 */
export default function LazySection({ children, minHeight = 320, rootMargin = "500px 0px", label }: { children: ReactNode; minHeight?: number; rootMargin?: string; label?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin });
    observer.observe(node);
    return () => observer.disconnect();
  }, [visible, rootMargin]);

  if (visible) return <>{children}</>;
  return <div ref={ref} style={{ minHeight }} aria-busy="true" aria-label={label ? `${label} will load as you scroll` : undefined} />;
}
