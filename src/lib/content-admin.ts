import { z } from "zod";

// Validation shared by the catalogue-content APIs (collections, banners, FAQ, size guides).
const optionalUrl = z.string().trim().max(500).refine((v) => v === "" || /^https:\/\//.test(v) || v.startsWith("/"), "Use an https link or a path starting with /.").optional().default("");

export const RESERVED_COLLECTION_SLUGS = ["new-arrivals", "best-sellers", "featured", "trending"];

export const collectionSchema = z.object({
  name: z.string().trim().min(2, "Collection name is required.").max(80),
  description: z.string().trim().max(500).optional().default(""),
  imageUrl: optionalUrl,
  isActive: z.boolean().default(true),
  isExclusive: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  productIds: z.array(z.string().min(1).max(100)).max(300).default([]),
});

export const BANNER_PLACEMENTS = [
  { value: "HOME_PROMO", label: "Homepage promo row (below the trust strip)" },
  { value: "SALE_TOP", label: "Top of the Sale page" },
] as const;

export const bannerSchema = z.object({
  title: z.string().trim().min(2, "Banner title is required.").max(100),
  subtitle: z.string().trim().max(200).optional().default(""),
  imageUrl: z.string().trim().max(500).refine((v) => /^https:\/\//.test(v) || v.startsWith("/"), "Add a banner image."),
  linkUrl: optionalUrl,
  ctaLabel: z.string().trim().max(40).optional().default(""),
  placement: z.enum(["HOME_PROMO", "SALE_TOP"]).default("HOME_PROMO"),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
  startsAt: z.string().optional().nullable(),
  endsAt: z.string().optional().nullable(),
});

export const faqSchema = z.object({
  question: z.string().trim().min(5, "Write the question.").max(200),
  answer: z.string().trim().min(5, "Write the answer.").max(2000),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true),
});

export const sizeGuideSchema = z.object({
  categoryId: z.string().min(1).max(100),
  title: z.string().trim().min(2).max(100),
  unit: z.enum(["cm", "inch"]).default("cm"),
  columns: z.array(z.string().trim().min(1).max(30)).min(2, "Add at least two columns.").max(10),
  rows: z.array(z.array(z.string().trim().max(30)).max(10)).min(1, "Add at least one row.").max(30),
});

export type SizeGuideTable = { columns: string[]; rows: string[][] };

/** Reads a stored size-guide table, tolerating older or empty values. */
export function readSizeTable(value: unknown): SizeGuideTable | null {
  if (!value || typeof value !== "object") return null;
  const v = value as { columns?: unknown; rows?: unknown };
  if (!Array.isArray(v.columns) || !Array.isArray(v.rows)) return null;
  return { columns: v.columns.map(String), rows: v.rows.filter(Array.isArray).map((r) => (r as unknown[]).map(String)) };
}

export const parseOptionalDate = (value: string | null | undefined) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};
