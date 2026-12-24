import type { ReactNode } from "react";
import FeatureIcon from "@/components/shop/FeatureIcon";
import type { FeatureIconKey } from "@/lib/rich-content";

/* Buy-box pieces of the product page, filled from the product form (premium content). */

export function BuyBoxBadges({ items }: { items: string[] }) {
  return (
    <>
      {items.map((item) => (
        <span key={item} className="rounded-full bg-[#EDEDED] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#5F5F5F]">{item}</span>
      ))}
    </>
  );
}

export function BuyBoxIcons({ items }: { items: Array<{ icon: FeatureIconKey; label: string }> }) {
  return (
    <ul className={`mt-6 grid gap-x-2 gap-y-4 ${items.length === 4 ? "grid-cols-4" : items.length === 2 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"} ${items.length > 4 ? "sm:grid-cols-6" : ""}`} aria-label="Product highlights">
      {items.map((item) => (
        <li key={item.label} className="flex flex-col items-center text-center">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-[#F0F0F0] text-[#6E6E6E] ring-1 ring-[#DDDDDD]">
            <FeatureIcon name={item.icon} className="h-5 w-5" />
          </span>
          <span className="mt-2 text-[11px] leading-tight text-neutral-700">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function BuyBoxChecklist({ title, items }: { title?: string | null; items: string[] }) {
  return (
    <div className="mt-6">
      {title && <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-neutral-800">{title}</p>}
      <ul className="space-y-2">
        {items.map((item) => (
          <li key={item} className="flex items-start gap-2.5 text-sm text-neutral-700">
            <svg viewBox="0 0 16 16" aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#6E6E6E]"><path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BuyBoxOffer({ text }: { text: string }) {
  return (
    <p className="mb-5 flex items-center justify-center gap-2 rounded-md border border-[#CACACA]/60 bg-gradient-to-r from-[#F6F6F6] via-[#F0F0F0] to-[#F6F6F6] px-4 py-2.5 text-center text-xs font-medium text-[#565656]">
      <svg viewBox="0 0 16 16" aria-hidden="true" className="h-4 w-4 shrink-0"><path d="M2 8.6V3h5.6L14 9.4 9.4 14 2 8.6Zm3-3.1h.01" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" /></svg>
      {text}
    </p>
  );
}

/** Collapsible sections under the buy button (details, care, size guide, specifications, shipping…). */
export function ProductAccordions({ items }: { items: Array<{ key: string; title: string; content: ReactNode; open?: boolean }> }) {
  if (!items.length) return null;
  return (
    <div className="mt-7 divide-y divide-neutral-200 border-y border-neutral-200">
      {items.map((item) => (
        <details key={item.key} open={item.open} className="group/acc">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-xs font-semibold uppercase tracking-[0.18em] text-neutral-900 [&::-webkit-details-marker]:hidden">
            {item.title}
            <span aria-hidden="true" className="relative h-3 w-3 shrink-0">
              <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-neutral-700" />
              <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-neutral-700 transition-transform duration-300 group-open/acc:scale-y-0" />
            </span>
          </summary>
          <div className="pb-5 text-sm leading-7 text-neutral-600">{item.content}</div>
        </details>
      ))}
    </div>
  );
}

/** Rating and sales line under the title, from real reviews and orders only. */
export function SocialProof({ ratingAvg, ratingCount, sold }: { ratingAvg: number; ratingCount: number; sold: number }) {
  const parts: ReactNode[] = [];
  if (ratingCount > 0) {
    const full = Math.round(ratingAvg);
    parts.push(
      <a key="rating" href="#reviews" className="inline-flex items-center gap-1.5 hover:text-neutral-900">
        <span aria-hidden="true" className="tracking-[0.1em] text-[#939393]">{"★★★★★".slice(0, full)}<span className="text-neutral-300">{"★★★★★".slice(full)}</span></span>
        <span className="font-medium text-neutral-900">{ratingAvg.toFixed(1)}</span>
        <span className="underline decoration-neutral-300 underline-offset-4">{ratingCount} {ratingCount === 1 ? "review" : "reviews"}</span>
      </a>,
    );
  }
  if (sold >= 10) {
    const rounded = sold >= 1000 ? `${Math.floor(sold / 100) / 10}k+` : sold >= 100 ? `${Math.floor(sold / 50) * 50}+` : `${Math.floor(sold / 10) * 10}+`;
    parts.push(<span key="sold">{rounded} sold</span>);
  }
  if (!parts.length) return null;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-neutral-600">
      {parts.map((part, index) => (
        <span key={index} className="inline-flex items-center gap-3">{index > 0 && <span aria-hidden="true" className="h-3 w-px bg-neutral-300" />}{part}</span>
      ))}
    </p>
  );
}
