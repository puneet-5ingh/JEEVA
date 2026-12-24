"use client";

import { useEffect } from "react";

/*
 * Edge-refracting glass. Each glass bar gets its own SVG displacement map sized to its box and corner radius:
 * the rim bends what is behind it like a real lens, the middle stays still and frosted. Chromium supports
 * url() in backdrop-filter; other browsers keep the CSS frosted fallback (blur + saturate) from globals.css.
 */
const SELECTOR = ".jeeva-liquid, .jeeva-liquid-panel, .jeeva-liquid-pill, .jeeva-liquid-dark, .jeeva-glass, .jeeva-glass-panel";
const NS = "http://www.w3.org/2000/svg";

function mapUrl(w: number, h: number, r: number) {
  const inset = Math.max(5, Math.min(16, Math.min(w, h) * 0.23));
  const innerR = Math.max(0, r - inset * 0.8);
  const svg = `<svg xmlns="${NS}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>` +
    `<linearGradient id="x" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="red"/></linearGradient>` +
    `<linearGradient id="y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="blue"/></linearGradient></defs>` +
    `<rect width="${w}" height="${h}" fill="#000"/>` +
    `<rect width="${w}" height="${h}" rx="${r}" fill="url(#x)"/>` +
    `<rect width="${w}" height="${h}" rx="${r}" fill="url(#y)" style="mix-blend-mode:difference"/>` +
    `<rect x="${inset}" y="${inset}" width="${Math.max(1, w - inset * 2)}" height="${Math.max(1, h - inset * 2)}" rx="${innerR}" fill="rgb(128 128 128 / 0.94)" style="filter:blur(${(inset * 0.85).toFixed(1)}px)"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export default function LiquidLens() {
  useEffect(() => {
    // Only Chromium renders SVG filters inside backdrop-filter; elsewhere the CSS fallback stays.
    if (!/Chrome|Chromium|Edg\//.test(navigator.userAgent) || /Firefox/.test(navigator.userAgent)) return;

    const holder = document.createElementNS(NS, "svg");
    holder.setAttribute("aria-hidden", "true");
    holder.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
    document.body.appendChild(holder);

    let next = 0;
    const lenses = new Map<Element, { filter: SVGFilterElement; key: string }>();

    const fit = (el: HTMLElement) => {
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      if (w < 8 || h < 8) return;
      const cs = getComputedStyle(el);
      const tail = cs.getPropertyValue("--jeeva-lens-tail").trim() || "blur(5px) saturate(1.8)";
      const r = Math.min(parseFloat(cs.borderTopLeftRadius) || 0, h / 2, w / 2);
      const key = `${w}x${h}r${r}|${tail}`;
      let lens = lenses.get(el);
      if (lens?.key === key) return;
      if (!lens) {
        const filter = document.createElementNS(NS, "filter") as SVGFilterElement;
        filter.id = `jeeva-lens-${next++}`;
        filter.setAttribute("color-interpolation-filters", "sRGB");
        for (const [k, v] of [["x", "0"], ["y", "0"], ["width", "100%"], ["height", "100%"]] as const) filter.setAttribute(k, v);
        filter.innerHTML = `<feImage x="0" y="0" preserveAspectRatio="none" result="map"/><feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="B"/>`;
        holder.appendChild(filter);
        lens = { filter, key: "" };
        lenses.set(el, lens);
      }
      const img = lens.filter.querySelector("feImage")!;
      img.setAttribute("href", mapUrl(w, h, r));
      img.setAttribute("width", String(w));
      img.setAttribute("height", String(h));
      lens.filter.querySelector("feDisplacementMap")!.setAttribute("scale", String(-Math.min(70, Math.min(w, h) * 2.3)));
      lens.key = key;
      el.style.setProperty("backdrop-filter", `url(#${lens.filter.id}) ${tail}`);
    };

    const watched = new WeakSet<Element>();
    const resize = new ResizeObserver((entries) => entries.forEach((e) => fit(e.target as HTMLElement)));
    // Touch an element only after React has hydrated it (it then carries React's internal key);
    // changing a server-rendered element earlier makes React report a hydration mismatch.
    const hydrated = (el: Element) => Object.keys(el).some((k) => k.startsWith("__reactFiber"));
    const pending = new Set<HTMLElement>();
    const start = (el: HTMLElement) => {
      if (watched.has(el)) return;
      if (!hydrated(el)) { pending.add(el); return; }
      pending.delete(el);
      watched.add(el);
      resize.observe(el); // fires once now, and again whenever the size changes (also when a hidden bar appears)
    };
    const retry = window.setInterval(() => { pending.forEach((el) => (el.isConnected ? start(el) : pending.delete(el))); }, 250);
    const track = (root: ParentNode) => root.querySelectorAll<HTMLElement>(SELECTOR).forEach(start);
    track(document);

    const mutations = new MutationObserver((list) => {
      for (const m of list) {
        m.addedNodes.forEach((n) => { if (n instanceof HTMLElement) { if (n.matches(SELECTOR)) start(n); track(n); } });
        m.removedNodes.forEach((n) => {
          if (!(n instanceof HTMLElement)) return;
          for (const [el, lens] of lenses) if (n === el || n.contains(el)) { resize.unobserve(el); watched.delete(el); lens.filter.remove(); lenses.delete(el); }
        });
        if (m.type === "attributes" && m.target instanceof HTMLElement && m.target.matches(SELECTOR)) start(m.target);
      }
    });
    mutations.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });

    return () => { window.clearInterval(retry); mutations.disconnect(); resize.disconnect(); holder.remove(); };
  }, []);
  return null;
}
