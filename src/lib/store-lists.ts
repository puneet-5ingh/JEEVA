import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { discountPercent, publicProductWhere } from "@/lib/catalog";
import { withDealPricing } from "@/lib/deals";
import type { StoreProduct } from "@/components/shop/CategoryProductCard";
import { cardPhotos } from "@/lib/card-colors";
import { cached, cacheKey, TTL } from "@/lib/cache";

/**
 * Store product lists that load 24 at a time as the shopper scrolls (Search, Sale, Collections,
 * Seller store). The page renders the first page; /api/store/list returns the next ones with exactly
 * the same filters and order, so the two never disagree.
 */
export const LIST_PAGE_SIZE = 24;
export type ListKind = "search" | "sale" | "collection" | "seller";
export type ListParams = Record<string, string | undefined>;
type Order = Prisma.ProductOrderByWithRelationInput[];
// A stable tie-breaker so paging never repeats or skips a product.
const stable = (order: Order): Order => [...order, { id: "asc" }];

const cardInclude = {
  media: { where: { type: "IMAGE" as const }, orderBy: { sortOrder: "asc" as const }, take: 12, select: { url: true, colorName: true } },
  brand: { select: { name: true } },
  variants: { where: { isActive: true }, select: { colorName: true, colorHex: true, stock: true } },
} satisfies Prisma.ProductInclude;

export type ListProduct = StoreProduct & { ratingAvg?: number; ratingCount?: number };

async function toCards(rows: Prisma.ProductGetPayload<{ include: typeof cardInclude }>[]): Promise<ListProduct[]> {
  const priced = await withDealPricing(rows);
  return priced.map((row) => ({
    id: row.id, title: row.title, slug: row.slug,
    price: row.price.toString(), compareAtPrice: row.compareAtPrice?.toString() ?? null,
    badge: row.badge, ...cardPhotos(row.media, row.variants), brandName: row.brand?.name ?? null,
    inStock: row.variants.some((variant) => variant.stock > 0), isNewArrival: row.isNewArrival,
    ratingAvg: Number(row.ratingAvg), ratingCount: row.ratingCount,
  }));
}

/* ---------- Search ---------- */
export function searchFilters(params: ListParams) {
  const query = (params.q ?? "").trim().slice(0, 80);
  const category = (params.category || "").slice(0, 80);
  const brand = (params.brand || "").slice(0, 80);
  const size = (params.size || "").slice(0, 30);
  const color = (params.color || "").slice(0, 40);
  const minPrice = Number(params.minPrice);
  const maxPrice = Number(params.maxPrice);
  const sort = params.sort || "relevance";
  const where: Prisma.ProductWhereInput = { ...publicProductWhere };
  if (query) where.OR = [
    { title: { contains: query, mode: "insensitive" } },
    { description: { contains: query, mode: "insensitive" } },
    { slug: { contains: query, mode: "insensitive" } },
    { tags: { has: query } },
  ];
  if (category) where.category = { slug: category, isActive: true };
  if (brand) where.brand = { slug: brand };
  const priceRange: { gte?: number; lte?: number } = {};
  if (Number.isFinite(minPrice) && params.minPrice) priceRange.gte = minPrice;
  if (Number.isFinite(maxPrice) && params.maxPrice) priceRange.lte = maxPrice;
  if (Object.keys(priceRange).length) where.price = priceRange;
  if (size || color || params.availability === "in-stock") where.variants = { some: { isActive: true, ...(size ? { size: { equals: size, mode: "insensitive" as const } } : {}), ...(color ? { colorName: { equals: color, mode: "insensitive" as const } } : {}), ...(params.availability === "in-stock" ? { stock: { gt: 0 } } : {}) } };
  if (params.availability === "out-of-stock") where.variants = { none: { isActive: true, stock: { gt: 0 } } };
  const orderBy: Order = sort === "price-asc" ? [{ price: "asc" }] : sort === "price-desc" ? [{ price: "desc" }] : sort === "newest" ? [{ createdAt: "desc" }] : sort === "best-selling" ? [{ salesCount: "desc" }, { ratingAvg: "desc" }] : [{ isFeatured: "desc" }, { salesCount: "desc" }, { createdAt: "desc" }];
  return { where, orderBy: stable(orderBy), query, category, brand, size, color, sort };
}

/* ---------- Collections ---------- */
export const BUILT_IN_COLLECTIONS = ["new-arrivals", "best-sellers", "featured", "trending"] as const;
export async function collectionFilters(slug: string): Promise<{ where: Prisma.ProductWhereInput; orderBy: Order } | null> {
  const owned = (BUILT_IN_COLLECTIONS as readonly string[]).includes(slug) ? null : await db.collection.findFirst({ where: { slug, isActive: true }, select: { id: true } });
  if (!owned && !(BUILT_IN_COLLECTIONS as readonly string[]).includes(slug)) return null;
  const where: Prisma.ProductWhereInput = owned
    ? { ...publicProductWhere, collections: { some: { collectionId: owned.id } } }
    : slug === "new-arrivals" ? { ...publicProductWhere, isNewArrival: true }
      : slug === "best-sellers" ? { ...publicProductWhere, OR: [{ isBestSeller: true }, { salesCount: { gt: 0 } }] }
        : slug === "featured" ? { ...publicProductWhere, isFeatured: true }
          : { ...publicProductWhere, isTrending: true };
  const orderBy: Order = slug === "best-sellers" ? [{ isBestSeller: "desc" }, { salesCount: "desc" }, { createdAt: "desc" }] : [{ createdAt: "desc" }];
  return { where, orderBy: stable(orderBy) };
}

/* ---------- Seller store ---------- */
export const SELLER_SORTS: Record<"popular" | "new" | "price-asc" | "price-desc", { label: string; order: Order }> = {
  popular: { label: "Most popular", order: [{ isBestSeller: "desc" }, { salesCount: "desc" }] },
  new: { label: "Newest", order: [{ createdAt: "desc" }] },
  "price-asc": { label: "Price: low to high", order: [{ price: "asc" }] },
  "price-desc": { label: "Price: high to low", order: [{ price: "desc" }] },
};
export type SellerSortKey = keyof typeof SELLER_SORTS;
export function sellerFilters(sellerId: string, params: ListParams) {
  const sortKey: SellerSortKey = params.sort && params.sort in SELLER_SORTS ? (params.sort as SellerSortKey) : "popular";
  const term = (params.q ?? "").trim().slice(0, 80);
  const where: Prisma.ProductWhereInput = { ...publicProductWhere, sellerId, ...(term ? { title: { contains: term, mode: "insensitive" } } : {}) };
  return { where, orderBy: stable(SELLER_SORTS[sortKey].order), sortKey, term };
}

/* ---------- Sale: ordered by the real discount (deals and offers included) ---------- */
export const SALE_THRESHOLDS = [10, 20, 30, 40, 50];
export async function saleProductIds(threshold: number): Promise<string[]> {
  const now = new Date();
  // Light rows only (no photos or variants); the heavy card data is loaded for one page at a time.
  const rows = await db.product.findMany({
    where: { ...publicProductWhere, OR: [{ compareAtPrice: { not: null } }, { flashSales: { some: { flashSale: { isActive: true, startsAt: { lte: now }, endsAt: { gt: now } } } } }] },
    orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    take: 2000,
    select: { id: true, price: true, compareAtPrice: true, sellerId: true },
  });
  const priced = await withDealPricing(rows, now);
  return priced
    .map((row) => ({ id: row.id, discount: discountPercent(Number(row.price), row.compareAtPrice ? Number(row.compareAtPrice) : null) }))
    .filter((row) => row.discount > 0 && row.discount >= threshold)
    .sort((a, b) => b.discount - a.discount)
    .map((row) => row.id);
}

async function cardsByIds(ids: string[]): Promise<ListProduct[]> {
  if (!ids.length) return [];
  const rows = await db.product.findMany({ where: { ...publicProductWhere, id: { in: ids } }, include: cardInclude });
  const cards = new Map((await toCards(rows)).map((card) => [card.id, card]));
  return ids.flatMap((id) => (cards.has(id) ? [cards.get(id)!] : []));
}

/** One page of a list, plus the total, for the page (offset 0) and for the scroll API. */
export function loadListPage(kind: ListKind, key: string, params: ListParams, offset: number, take = LIST_PAGE_SIZE): Promise<{ products: ListProduct[]; total: number } | null> {
  return cached(cacheKey("list", kind, key, params, offset, take), () => loadListPageFromDb(kind, key, params, offset, take), { ttl: TTL.list, tags: ["lists", "catalog"] });
}

async function loadListPageFromDb(kind: ListKind, key: string, params: ListParams, offset: number, take = LIST_PAGE_SIZE): Promise<{ products: ListProduct[]; total: number } | null> {
  if (kind === "sale") {
    const threshold = SALE_THRESHOLDS.includes(Number(params.discount)) ? Number(params.discount) : 0;
    const ids = await saleProductIds(threshold);
    return { products: await cardsByIds(ids.slice(offset, offset + take)), total: ids.length };
  }
  const filters = kind === "search" ? searchFilters(params) : kind === "seller" ? sellerFilters(key, params) : await collectionFilters(key);
  if (!filters) return null;
  if (kind === "seller" && !(await db.seller.findFirst({ where: { id: key, status: "ACTIVE" }, select: { id: true } }))) return null;
  const [rows, total] = await Promise.all([
    db.product.findMany({ where: filters.where, orderBy: filters.orderBy, skip: offset, take, include: cardInclude }),
    db.product.count({ where: filters.where }),
  ]);
  return { products: await toCards(rows), total };
}
