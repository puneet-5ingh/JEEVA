import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import { cached, TTL } from "@/lib/cache";

/**
 * Everything the product page shows that is the same for every shopper: the product, its media, active
 * variants with stock, brand, category, the default delivery option, the seller and related products.
 * Read through the cache with tags for the product and each of its variants, so a stock change, a price
 * edit or an approval deletes this entry and the next visitor sees fresh details.
 * Per-shopper parts (recently viewed, sign-in) and live pricing (deals, offers) stay outside the cache.
 */
async function loadFromDb(slug: string) {
  const product = await db.product.findFirst({ where: { slug, status: "ACTIVE", deletedAt: null, category: { isActive: true } } });
  if (!product) return null;
  const soldBy = product.sellerId
    ? await db.seller.findFirst({ where: { id: product.sellerId, status: "ACTIVE" }, select: { id: true, businessName: true } })
    : null;
  const [media, variants, brand, category, shipping, related] = await Promise.all([
    db.productMedia.findMany({ where: { productId: product.id }, orderBy: { sortOrder: "asc" } }),
    db.productVariant.findMany({ where: { productId: product.id, isActive: true }, orderBy: { sku: "asc" } }),
    product.brandId ? db.brand.findUnique({ where: { id: product.brandId }, select: { id: true, name: true } }) : Promise.resolve(null),
    db.category.findUnique({ where: { id: product.categoryId }, select: { id: true, name: true, slug: true, sizeGuide: true } }),
    db.shippingMethod.findFirst({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { price: true, freeAbove: true, minDays: true, maxDays: true } }),
    db.product.findMany({ where: { status: "ACTIVE", deletedAt: null, categoryId: product.categoryId, category: { isActive: true }, id: { not: product.id } }, orderBy: [{ isBestSeller: "desc" }, { salesCount: "desc" }], take: 4, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { colorName: true, colorHex: true, stock: true } } } }).then(async (rows) => rows.length >= 4 ? rows : [...rows, ...(await db.product.findMany({ where: { ...publicProductWhere, id: { notIn: [product.id, ...rows.map((r) => r.id)] } }, orderBy: [{ isBestSeller: "desc" }, { salesCount: "desc" }], take: 4 - rows.length, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { colorName: true, colorHex: true, stock: true } } } }))]),
  ]);
  return { product, soldBy, media, variants, brand, category, shipping, related };
}

export type ProductPageData = NonNullable<Awaited<ReturnType<typeof loadFromDb>>>;

export function loadProductPageData(slug: string): Promise<ProductPageData | null> {
  return cached(`product-page|${slug}`, () => loadFromDb(slug), {
    ttl: TTL.product,
    tags: ["catalog"],
    tagsFrom: (data) => [`product:${data.product.id}`, ...data.variants.map((variant) => `variant:${variant.id}`)],
  });
}
