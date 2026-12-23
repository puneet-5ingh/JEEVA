import type { ReactNode } from "react";
import { formatINR } from "@/lib/money";
import { discountPercent } from "@/lib/catalog";
import CardImages from "@/components/shop/CardImages";
import { CardColorProvider, CardColorSwatches, CardLink } from "@/components/shop/CardColors";
import type { CardColor } from "@/lib/card-colors";

export type StoreProduct = {
  id: string;
  title: string;
  slug: string;
  price: string;
  compareAtPrice: string | null;
  badge: string | null;
  image: string | null;
  /** All card photos in order (the first is `image`); several photos make the card swipeable. */
  images?: string[] | null;
  /** Colours the product comes in (shown as swatches under the card when there are two or more). */
  colors?: CardColor[] | null;
  brandName: string | null;
  inStock: boolean;
  isNewArrival: boolean;
  ratingAvg?: number | null;
  ratingCount?: number | null;
};

/** Grid for product cards. The hanger wrapper gives every card the New Arrivals look and hover. */
export const PRODUCT_GRID_CLASS = "category-experience experience-hanger grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 lg:gap-y-12";

/**
 * The one JEEVA product card, used on every store page (the New Arrivals look): hanger hook, soft
 * frame, and the luxury hover (frame lifts, gold hairline, title warms to gold).
 * `action` adds a small button in the photo's top-right corner, e.g. remove.
 */
export function CategoryProductCard({
  product,
  displayType = "GRID",
  action,
}: {
  product: StoreProduct;
  displayType?: string;
  action?: ReactNode;
}) {
  const price = Number(product.price);
  const compareAt = product.compareAtPrice ? Number(product.compareAtPrice) : null;
  const discount = discountPercent(price, compareAt);
  const rated = (product.ratingCount ?? 0) > 0 && Number(product.ratingAvg) > 0;

  const hanger = displayType === "HANGER";
  const gallery = (product.images?.length ? product.images : product.image ? [product.image] : []).slice(0, 5);

  return (
    <article
      className={[
        "group relative min-w-0 jeeva-luxury-card hanger-card",
        displayType === "FLOATING" ? "floating-item" : "",
        displayType === "ROOM" ? "room-item" : "",
        displayType === "SHELF" ? "shelf-product" : "",
        product.isNewArrival ? "is-new-arrival" : "",
      ].filter(Boolean).join(" ")}
    >
      <CardColorProvider colors={product.colors ?? []}>
      <span className="jeeva-hanger-hook" aria-hidden="true" />
      <CardLink href={`/products/${product.slug}`} className="block">
        <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-[#eeece7]">
          {gallery.length ? (
            <CardImages images={gallery} title={product.title} imageClassName={hanger ? "hanger-product-image" : ""} dots={product.inStock ? "center" : "right"} />
          ) : (
            <div className="flex h-full items-center justify-center">
              <span className="text-xs text-neutral-400">Image coming soon</span>
            </div>
          )}

          <div className={`absolute left-3 top-3 flex flex-wrap gap-2 ${action ? "pr-10" : ""}`}>
            {product.isNewArrival && (
              <span className="bg-[#D4AF72] px-2 py-1 text-[10px] font-semibold uppercase text-[#090909]">
                New Arrival
              </span>
            )}
            {discount > 0 && (
              <span className="bg-white px-2 py-1 text-[10px] font-semibold text-[#090909]">
                -{discount}%
              </span>
            )}
            {product.badge && (
              <span className="bg-[#090909]/85 px-2 py-1 text-[10px] uppercase tracking-wider text-white">
                {product.badge}
              </span>
            )}
          </div>

          {!product.inStock && (
            <span className="absolute bottom-3 left-3 bg-black/80 px-3 py-2 text-[10px] uppercase tracking-wider text-white">
              Out of stock
            </span>
          )}
        </div>

        <div className="pt-4">
          <p className="text-[10px] uppercase tracking-[0.18em] text-[#8A8175]">
            {product.brandName ?? "JEEVA"}
          </p>
          <h3 className="mt-1 line-clamp-2 text-sm text-[#171717] transition group-hover:text-[#A17A3F]">
            {product.title}
          </h3>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{formatINR(price)}</span>
            {compareAt && compareAt > price && (
              <span className="text-xs text-[#999] line-through">
                {formatINR(compareAt)}
              </span>
            )}
          </div>
          {rated && (
            <p className="mt-1 text-[11px] text-[#8A8175]">
              <span className="text-[#A17A3F]">★</span> {Number(product.ratingAvg).toFixed(1)} <span className="text-[#aaa39a]">({product.ratingCount})</span>
            </p>
          )}
        </div>
      </CardLink>
      <CardColorSwatches />
      {action && <div className="jeeva-card-action absolute right-2.5 top-2.5 z-10">{action}</div>}
      </CardColorProvider>
    </article>
  );
}
