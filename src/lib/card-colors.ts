/**
 * Colour swatches for product cards: one entry per colour the product comes in, with its shade,
 * whether any size is in stock, and the photos tagged with that colour. Safe in client components.
 */
export type CardColor = { name: string; hex: string | null; inStock: boolean; images: string[] };

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

// Shades for common colour names when the seller did not pick one (matched by word, most specific first).
const NAMED: Array<[RegExp, string]> = [
  [/off[\s-]?white|ivory|cream/i, "#f3ecdd"], [/white/i, "#f7f7f5"], [/charcoal/i, "#36393d"], [/black|jet/i, "#151515"],
  [/navy/i, "#1f2a44"], [/sky|powder|baby blue/i, "#9cc8ea"], [/teal|turquoise/i, "#2a8080"], [/blue|indigo|denim/i, "#2f5fb3"],
  [/olive/i, "#6f7a3a"], [/mint/i, "#a8dcc3"], [/green|emerald/i, "#2f7a4d"], [/maroon|wine|burgundy/i, "#6e1f2d"],
  [/rust/i, "#b2472b"], [/red|crimson/i, "#c0392b"], [/peach/i, "#f4b393"], [/pink|rose|blush/i, "#e7a3b6"],
  [/lavender|lilac/i, "#b8a2d9"], [/purple|violet|plum/i, "#6b4c9a"], [/mustard/i, "#d2a019"], [/yellow/i, "#ecc94b"],
  [/orange/i, "#e67e22"], [/gold/i, "#c9a44c"], [/silver/i, "#c3c5c8"], [/khaki/i, "#b8a77d"], [/beige|nude|sand|camel/i, "#d6bf9c"],
  [/tan/i, "#c19a6b"], [/brown|chocolate|coffee/i, "#6b4a2f"], [/grey|gray|ash/i, "#9b9b9b"],
];

export function colorShade(name: string, hex: string | null | undefined): string | null {
  if (hex && HEX.test(hex.trim())) return hex.trim();
  if (/multi|print|assorted/i.test(name)) return null; // drawn as a multicolour swatch
  return NAMED.find(([pattern]) => pattern.test(name))?.[1] ?? null;
}

/** Colours in variant order, merged by name (case-insensitive), with up to 4 photos each. */
export function buildCardColors(
  variants: Array<{ colorName?: string | null; colorHex?: string | null; stock: number }>,
  media: Array<{ url: string; colorName?: string | null }>,
): CardColor[] {
  const byName = new Map<string, CardColor>();
  for (const variant of variants) {
    const name = variant.colorName?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const entry = byName.get(key) ?? { name, hex: null, inStock: false, images: [] };
    entry.hex = entry.hex ?? (variant.colorHex && HEX.test(variant.colorHex.trim()) ? variant.colorHex.trim() : null);
    if (variant.stock > 0) entry.inStock = true;
    byName.set(key, entry);
  }
  for (const item of media) {
    const entry = item.colorName ? byName.get(item.colorName.trim().toLowerCase()) : undefined;
    if (entry && entry.images.length < 4) entry.images.push(item.url);
  }
  return [...byName.values()].slice(0, 12);
}

/** Card photo fields from a product's photos and variants. */
export function cardPhotos(
  media: Array<{ url: string; colorName?: string | null }>,
  variants: Array<{ colorName?: string | null; colorHex?: string | null; stock: number }>,
) {
  return { image: media[0]?.url ?? null, images: media.slice(0, 5).map((item) => item.url), colors: buildCardColors(variants, media) };
}
