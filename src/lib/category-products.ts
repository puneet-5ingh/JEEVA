import { db } from "@/lib/db";
import { withDealPricing } from "@/lib/deals";
import { cardPhotos, type CardColor } from "@/lib/card-colors";
import { cached, cacheKey, TTL } from "@/lib/cache";

/** One product card on a category page (server-rendered first page and scroll-loaded pages share it). */
export type CategoryCardData = {
  id: string; slug: string; title: string; image: string | null; images: string[]; colors: CardColor[]; brandName: string | null;
  price: string; compareAtPrice: string | null;
  isNewArrival: boolean; isBestSeller: boolean; isFeatured: boolean; inStock: boolean;
};

export const CATEGORY_PAGE_SIZE = 24;

/** The category and every active descendant, so a parent (e.g. Fashion) shows products of nested groups. */
export function categoryTreeIds(rootId: string): Promise<string[]> {
  return cached(cacheKey("category-tree", rootId), () => categoryTreeIdsFromDb(rootId), { ttl: TTL.navigation, tags: ["navigation", "catalog"] });
}

async function categoryTreeIdsFromDb(rootId: string): Promise<string[]> {
  const ids = [rootId];
  let frontier = [rootId];
  for (let depth = 0; frontier.length > 0 && depth < 8; depth += 1) {
    const children = await db.category.findMany({ where: { parentId: { in: frontier }, isActive: true }, select: { id: true } });
    frontier = children.map((c) => c.id).filter((id) => !ids.includes(id));
    ids.push(...frontier);
  }
  return ids;
}

/** A page of category cards with the price the cart will charge (deals and seller offers applied). */
export function loadCategoryCards(categoryIds: string[], options: { skip?: number; take?: number; newArrivalsOnly?: boolean } = {}): Promise<CategoryCardData[]> {
  return cached(cacheKey("category-cards", [...categoryIds].sort(), options), () => loadCategoryCardsFromDb(categoryIds, options), { ttl: TTL.list, tags: ["lists", "catalog"] });
}

async function loadCategoryCardsFromDb(categoryIds: string[], options: { skip?: number; take?: number; newArrivalsOnly?: boolean } = {}): Promise<CategoryCardData[]> {
  const rows = await db.product.findMany({
    where: { categoryId: { in: categoryIds }, status: "ACTIVE", deletedAt: null, ...(options.newArrivalsOnly ? { isNewArrival: true } : {}) },
    orderBy: [{ isNewArrival: "desc" }, { isFeatured: "desc" }, { createdAt: "desc" }, { id: "asc" }],
    skip: options.skip ?? 0,
    take: options.take ?? CATEGORY_PAGE_SIZE,
    select: {
      id: true, slug: true, title: true, price: true, compareAtPrice: true, sellerId: true,
      isNewArrival: true, isBestSeller: true, isFeatured: true,
      brand: { select: { name: true } },
      media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12, select: { url: true, colorName: true } },
      variants: { where: { isActive: true }, select: { colorName: true, colorHex: true, stock: true } },
    },
  });
  const priced = await withDealPricing(rows);
  return priced.map((row) => ({
    id: row.id, slug: row.slug, title: row.title, ...cardPhotos(row.media, row.variants), brandName: row.brand?.name ?? null,
    price: row.price.toString(), compareAtPrice: row.compareAtPrice?.toString() ?? null,
    isNewArrival: row.isNewArrival, isBestSeller: row.isBestSeller, isFeatured: row.isFeatured, inStock: row.variants.some((variant) => variant.stock > 0),
  }));
}

export function countCategoryProducts(categoryIds: string[]) {
  return cached(cacheKey("category-count", [...categoryIds].sort()), () => countCategoryProductsFromDb(categoryIds), { ttl: TTL.list, tags: ["lists", "catalog"] });
}

async function countCategoryProductsFromDb(categoryIds: string[]) {
  const where = { categoryId: { in: categoryIds }, status: "ACTIVE" as const, deletedAt: null };
  const [total, inStock] = await Promise.all([
    db.product.count({ where }),
    db.product.count({ where: { ...where, variants: { some: { isActive: true, stock: { gt: 0 } } } } }),
  ]);
  return { total, inStock };
}
