import type { ReactNode } from "react";
import { formatPrice as formatINR } from "@/lib/money";
import { discountPercent } from "@/lib/catalog";
import CardPhoto from "@/components/shop/CardPhoto";
import CardQuickAdd from "@/components/shop/CardQuickAdd";
import ImagePlaceholder from "@/components/shop/ImagePlaceholder";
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

/** Grid for product cards: 4 per row on a computer, 2 on a phone; 4px side gaps and 28px row gaps (magazine look). */
export const PRODUCT_GRID_CLASS = "grid grid-cols-2 gap-x-1 gap-y-7 md:grid-cols-3 lg:grid-cols-4";

/**
 * The one JEEVA product card: upright photo (14px corners, no border or shadow), "New in" tag, round
 * bag button, then name, price and colour dots. `action` adds a small button in the photo's top-right
 * corner (e.g. remove from wishlist). `displayType` is kept for older callers.
 */
export function CategoryProductCard({
  product,
  action,
  colorHint = null,
}: {
  product: StoreProduct;
  displayType?: string;
  action?: ReactNode;
  /** A colour to show first (from the Shop all colour filter). */
  colorHint?: string | null;
}) {
  const price = Number(product.price);
  const compareAt = product.compareAtPrice ? Number(product.compareAtPrice) : null;
  const discount = discountPercent(price, compareAt);
  const gallery = (product.images?.length ? product.images : product.image ? [product.image] : []).slice(0, 5);
  const href = `/products/${product.slug}`;

  return (
    <article className="group relative min-w-0">
      <CardColorProvider colors={product.colors ?? []} initial={colorHint}>
        <div className="relative">
          <CardLink href={href} className="block">
            <div className="relative aspect-[3/4] overflow-hidden rounded-[14px] bg-[#F5F5F5]">
              {gallery.length ? <CardPhoto images={gallery} title={product.title} /> : <ImagePlaceholder />}
              <div className={`jeeva-card-tags absolute left-2.5 top-2.5 z-[2] flex flex-wrap gap-1.5 ${action ? "pr-10" : ""}`}>
                {product.isNewArrival && <span className="rounded-full bg-white/90 px-2.5 py-[3px] text-[12px] text-[#0A0A0A]">New in</span>}
                {discount > 0 && <span className="jeeva-off-tag rounded-full px-2.5 py-[3px] text-[12px]">{discount}% off</span>}
                {product.badge && <span className="rounded-full bg-white/90 px-2.5 py-[3px] text-[12px] text-[#0A0A0A]">{product.badge}</span>}
              </div>
              {!product.inStock && <span className="absolute bottom-2.5 left-2.5 z-[2] rounded-full bg-white/90 px-2.5 py-[3px] text-[12px] text-[#5C5C5C]">Sold out</span>}
            </div>
          </CardLink>
          {product.inStock && <CardQuickAdd productId={product.id} title={product.title} href={href} />}
          {action && <div className="jeeva-card-action absolute right-2.5 top-2.5 z-10">{action}</div>}
        </div>
        <CardLink href={href} className="block pt-2.5">
          <h3 className="line-clamp-1 text-[14px] font-semibold leading-5 text-[#0A0A0A]">{product.title}</h3>
          <p className="mt-0.5 flex flex-wrap items-baseline gap-2 text-[14px] font-normal leading-5 text-[#0A0A0A]">
            <span>{formatINR(price)}</span>
            {compareAt && compareAt > price && <span className="text-[12px] text-[#8A8A8A] line-through">{formatINR(compareAt)}</span>}
          </p>
        </CardLink>
        <CardColorSwatches />
      </CardColorProvider>
    </article>
  );
}
