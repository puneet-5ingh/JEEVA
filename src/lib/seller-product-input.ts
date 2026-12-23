import { devLocalUploadEnabled, isDevLocalImagePath } from "@/lib/dev-local-upload";
import { isLocalImagePath } from "@/lib/media-paths";
import { z } from "zod";

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const money = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : String(value)),
  z.string().regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount."),
);

// Blank optional price (e.g. variant override left empty) becomes "no value", not an error.
const optionalMoney = z.preprocess(
  (value) => (value === "" || value === null || value === undefined ? undefined : String(value)),
  z.string().regex(/^\d+(\.\d{1,2})?$/, "Enter a valid amount.").optional(),
);

export const variantSchema = z.object({
  sku: z.string().trim().max(100).optional().nullable(),
  size: z.string().trim().max(40).optional().nullable(),
  colorName: z.string().trim().max(60).optional().nullable(),
  colorHex: z.string().trim().optional().nullable(),
  price: optionalMoney.nullable(),
  compareAtPrice: optionalMoney.nullable(),
  stock: z.coerce.number().int().min(0).max(100000),
  lowStockThreshold: z.coerce.number().int().min(0).max(10000).optional().nullable(),
});

export const productSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(20).max(10000),
  categoryId: z.string().min(1).max(100),
  brandId: z.string().max(100).optional().nullable(),
  gender: z.enum(["MEN", "WOMEN", "UNISEX"]),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  specs: z.record(z.string().max(80), z.string().max(500)).optional(),
  price: money,
  compareAtPrice: money.optional().nullable(),
  sellerCostPrice: money,
  weightGrams: z.coerce.number().int().min(1).max(100000),
  metaTitle: z.string().trim().max(180).optional().nullable(),
  metaDescription: z.string().trim().max(320).optional().nullable(),
  media: z.array(z.object({ url: z.string().min(10).max(500) })).min(1, "Add at least one product image.").max(10),
  variants: z.array(variantSchema).min(1, "Add at least one variant.").max(50),
});

// Only images uploaded through the seller photo upload are accepted (Cloudinary seller folder or our own server).
export function ownedImageUrl(raw: string) {
  if (devLocalUploadEnabled() && isDevLocalImagePath(raw)) return true;
  if (isLocalImagePath(raw) && raw.startsWith("/media/seller-products/")) return true;
  const cloud = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloud) return false;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.hostname === "res.cloudinary.com" && url.pathname.startsWith(`/${cloud}/image/upload/`) && url.pathname.includes("/jeeva/seller-products/");
  } catch {
    return false;
  }
}

export function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "product";
}

