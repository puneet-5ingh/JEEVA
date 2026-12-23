"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { colorShade, type CardColor } from "@/lib/card-colors";

/*
 * Colour swatches under a product card. Pointing at a swatch previews that colour's photos on the
 * card; clicking (or tapping) chooses it, and the card then opens the product page with that colour
 * already selected. A colour with no size in stock is shown crossed out but can still be previewed.
 */
type Ctx = { colors: CardColor[]; selected: string | null; preview: string | null; select: (name: string | null) => void; setPreview: (name: string | null) => void };
const CardColorContext = createContext<Ctx | null>(null);

export function CardColorProvider({ colors, children }: { colors: CardColor[]; children: ReactNode }) {
  const [selected, setSelected] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const value = useMemo(() => ({ colors, selected, preview, select: setSelected, setPreview }), [colors, selected, preview]);
  return <CardColorContext.Provider value={value}>{children}</CardColorContext.Provider>;
}

/** The colour on show (previewed or chosen) and its photos, or nulls when none / outside a provider. */
export function useCardColor(): { name: string | null; images: string[] | null } {
  const ctx = useContext(CardColorContext);
  const name = ctx ? ctx.preview ?? ctx.selected : null;
  const images = name ? ctx?.colors.find((color) => color.name === name)?.images ?? null : null;
  return { name, images: images && images.length ? images : null };
}

/** The card's link: carries the chosen colour to the product page. */
export function CardLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const ctx = useContext(CardColorContext);
  const target = ctx?.selected ? `${href}?color=${encodeURIComponent(ctx.selected)}` : href;
  return <Link href={target} className={className}>{children}</Link>;
}

const MAX_SHOWN = 5;

export function CardColorSwatches() {
  const ctx = useContext(CardColorContext);
  const [expanded, setExpanded] = useState(false);
  if (!ctx || ctx.colors.length < 2) return null;
  const { colors, selected, preview, select, setPreview } = ctx;
  const shown = expanded ? colors : colors.slice(0, MAX_SHOWN);
  const hidden = colors.length - shown.length;
  const active = preview ?? selected;
  const activeColor = colors.find((color) => color.name === active);

  return (
    <div className="mt-3" onMouseLeave={() => setPreview(null)}>
      <div role="radiogroup" aria-label="Colours" className="flex flex-wrap items-center gap-1.5">
        {shown.map((color) => {
          const shade = colorShade(color.name, color.hex);
          const isSelected = selected === color.name;
          return (
            <button
              key={color.name}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={`${color.name}${color.inStock ? "" : ", out of stock"}`}
              title={color.inStock ? color.name : `${color.name} (out of stock)`}
              onMouseEnter={() => setPreview(color.name)}
              onFocus={() => setPreview(color.name)}
              onBlur={() => setPreview(null)}
              onClick={() => select(isSelected ? null : color.name)}
              className={`relative grid h-6 w-6 place-items-center rounded-full transition duration-300 hover:scale-110 focus-visible:outline-none ${isSelected ? "ring-[1.5px] ring-[#A17A3F] ring-offset-2 ring-offset-transparent" : "ring-1 ring-black/10 hover:ring-[#A17A3F]/60"} ${color.inStock ? "" : "opacity-55"}`}
            >
              <span
                aria-hidden="true"
                className="h-[18px] w-[18px] rounded-full shadow-[inset_0_0_0_1px_rgba(0,0,0,.08),inset_0_-3px_6px_rgba(0,0,0,.12)]"
                style={{ background: shade ?? "conic-gradient(#e74c3c, #f1c40f, #2ecc71, #3498db, #9b59b6, #e74c3c)" }}
              />
              {!color.inStock && <span aria-hidden="true" className="pointer-events-none absolute h-px w-[22px] rotate-45 bg-[#171717]/70" />}
            </button>
          );
        })}
        {hidden > 0 && (
          <button type="button" onClick={() => setExpanded(true)} className="h-6 rounded-full px-1.5 text-[11px] text-[#8A8175] transition hover:text-[#A17A3F]" aria-label={`Show ${hidden} more colours`}>
            +{hidden}
          </button>
        )}
      </div>
      <p className="mt-1.5 h-4 truncate text-[11px] text-[#8A8175]" aria-live="polite">
        {activeColor ? `${activeColor.name}${activeColor.inStock ? "" : " · out of stock"}` : `${colors.length} colours`}
      </p>
    </div>
  );
}
