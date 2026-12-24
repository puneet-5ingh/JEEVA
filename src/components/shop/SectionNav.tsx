"use client";

import { useEffect, useState } from "react";

/** Sticky menu of the product page sections (below the header); the section on screen is underlined. */
export default function SectionNav({ items }: { items: Array<{ id: string; label: string }> }) {
  const [active, setActive] = useState(items[0]?.id ?? "");
  const [top, setTop] = useState(0);

  useEffect(() => {
    const header = document.querySelector<HTMLElement>("header.jeeva-store-header");
    const measure = () => setTop(header ? Math.max(0, header.getBoundingClientRect().height) : 0);
    measure();
    window.addEventListener("resize", measure);
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (visible) setActive(visible.target.id);
    }, { rootMargin: "-30% 0px -60% 0px" });
    items.forEach((item) => { const el = document.getElementById(item.id); if (el) observer.observe(el); });
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [items]);

  return (
    <nav aria-label="Product sections" className="sticky z-30 -mx-4 border-b border-neutral-200 bg-white/90 backdrop-blur sm:-mx-6 lg:-mx-8" style={{ top }}>
      <ul className="flex justify-start gap-6 overflow-x-auto px-4 sm:justify-center sm:gap-10 sm:px-6 [scrollbar-width:none]">
        {items.map((item) => (
          <li key={item.id} className="shrink-0">
            <a
              href={`#${item.id}`}
              className={`block border-b-2 py-3.5 text-[10px] font-semibold uppercase tracking-[0.2em] transition ${active === item.id ? "border-[#7E7E7E] text-neutral-900" : "border-transparent text-neutral-500 hover:text-neutral-900"}`}
            >
              {item.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
