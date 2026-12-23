/**
 * Live product preview: the product form (admin or seller) sends what is typed so far to the
 * /product-preview page shown in a frame beside the form. Both run on the same site; the page
 * accepts messages from its own parent window only and shows them, it never saves anything.
 */

export const PREVIEW_MESSAGE = "jeeva:product-preview";
export const PREVIEW_READY = "jeeva:product-preview-ready";

export type PreviewVariant = { size: string; colorName: string; colorHex: string; price: string; compareAtPrice: string; stock: number };

export type ProductPreviewData = {
  title: string;
  description: string;
  brandName: string | null;
  price: string;
  compareAtPrice: string;
  badge: string;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isFeatured: boolean;
  images: string[];
  videos: string[];
  specs: Array<[string, string]>;
  variants: PreviewVariant[];
  /** Premium sections as the form would save them (validated again in the preview). */
  richContent: unknown;
  /** Seller form: video sections are refused on save, so the preview says so. */
  sellerMode: boolean;
};

const str = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) : "");
const urls = (value: unknown) => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && item.length <= 500).slice(0, 12) : []);

/** Reads a message defensively: anything unexpected becomes an empty value. */
export function readPreviewData(raw: unknown): ProductPreviewData | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  const variants = Array.isArray(data.variants) ? data.variants.slice(0, 60).flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const v = item as Record<string, unknown>;
    const stock = Number(v.stock);
    return [{ size: str(v.size, 40), colorName: str(v.colorName, 40), colorHex: /^#[0-9a-f]{3,8}$/i.test(str(v.colorHex, 9)) ? str(v.colorHex, 9) : "", price: str(v.price, 20), compareAtPrice: str(v.compareAtPrice, 20), stock: Number.isFinite(stock) ? Math.max(0, Math.floor(stock)) : 0 }];
  }) : [];
  const specs = Array.isArray(data.specs) ? data.specs.slice(0, 30).flatMap((pair) => (Array.isArray(pair) && typeof pair[0] === "string" && typeof pair[1] === "string" ? [[pair[0].slice(0, 80), pair[1].slice(0, 500)] as [string, string]] : [])) : [];
  return {
    title: str(data.title, 200),
    description: str(data.description, 10000),
    brandName: str(data.brandName, 120) || null,
    price: str(data.price, 20),
    compareAtPrice: str(data.compareAtPrice, 20),
    badge: str(data.badge, 60),
    isNewArrival: data.isNewArrival === true,
    isBestSeller: data.isBestSeller === true,
    isFeatured: data.isFeatured === true,
    images: urls(data.images),
    videos: urls(data.videos).slice(0, 4),
    specs,
    variants,
    richContent: data.richContent,
    sellerMode: data.sellerMode === true,
  };
}

/** "Fabric: Linen" lines from the form's specifications box. */
export function specsFromText(text: string): Array<[string, string]> {
  return text.split(/\r?\n/).flatMap((line) => {
    const separator = line.indexOf(":");
    if (separator < 1) return [];
    const key = line.slice(0, separator).trim();
    const value = line.slice(separator + 1).trim();
    return key && value ? [[key, value] as [string, string]] : [];
  }).slice(0, 30);
}
