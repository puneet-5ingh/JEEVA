import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import { withDealPricing } from "@/lib/deals";
import { cardPhotos } from "@/lib/card-colors";
import type { StoreProduct } from "@/components/shop/CategoryProductCard";
import { cached, cacheKey, TTL } from "@/lib/cache";

/** One product with everything the Shop all filters need (built from live products, no extra app). */
export type ShopItem = {
  card: StoreProduct;
  title: string;
  price: number;
  gender: "MEN" | "WOMEN" | "UNISEX" | null;
  /** Top-level category (Fashion, Electronics …). */
  category: string;
  /** The product's own category (Shirts, Bags …). */
  type: string;
  fits: string[];
  variants: { size: string | null; color: string | null; stock: number }[];
  createdAt: number;
  sales: number;
  featured: boolean;
};

export const SHOP_ALL_LIMIT = 600;

const titleCase = (text: string) => text.trim().replace(/\s+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());

/** Shop all and category grids, read through the cache (cleared when products, stock or prices change). */
export function loadShopCatalogue(options: { categoryIds?: string[] } = {}): Promise<ShopItem[]> {
  return cached(cacheKey("shop-catalogue", { ids: options.categoryIds ? [...options.categoryIds].sort() : null }), () => loadShopCatalogueFromDb(options), { ttl: TTL.catalogue, tags: ["lists", "catalog"] });
}

async function loadShopCatalogueFromDb(options: { categoryIds?: string[] } = {}): Promise<ShopItem[]> {
  const rows = await db.product.findMany({
    where: options.categoryIds ? { ...publicProductWhere, categoryId: { in: options.categoryIds } } : publicProductWhere,
    orderBy: [{ isFeatured: "desc" }, { salesCount: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    take: SHOP_ALL_LIMIT,
    include: {
      media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12, select: { url: true, colorName: true } },
      brand: { select: { name: true } },
      category: { select: { name: true, parent: { select: { name: true, parent: { select: { name: true } } } } } },
      variants: { where: { isActive: true }, select: { size: true, colorName: true, colorHex: true, stock: true } },
    },
  });
  const priced = await withDealPricing(rows);
  return priced.map((row) => ({
    card: {
      id: row.id, title: row.title, slug: row.slug,
      price: row.price.toString(), compareAtPrice: row.compareAtPrice?.toString() ?? null,
      badge: row.badge, ...cardPhotos(row.media, row.variants), brandName: row.brand?.name ?? null,
      inStock: row.variants.some((v) => v.stock > 0), isNewArrival: row.isNewArrival,
    },
    title: row.title,
    price: Number(row.price),
    gender: row.gender ?? null,
    category: row.category?.parent?.parent?.name ?? row.category?.parent?.name ?? row.category?.name ?? "Other",
    type: row.category?.name ?? "Other",
    fits: [...new Set(row.tags.filter((tag) => /\bfit\b/i.test(tag)).map(titleCase))],
    variants: row.variants.map((v) => ({ size: v.size?.trim() || null, color: v.colorName?.trim() || null, stock: v.stock })),
    createdAt: row.createdAt.getTime(),
    sales: row.salesCount,
    featured: row.isFeatured,
  }));
}
