import Link from "next/link";
import { formatINR } from "@/lib/money";
import { discountPercent } from "@/lib/catalog";

export type StoreProduct = {
  id: string;
  title: string;
  slug: string;
  price: string;
  compareAtPrice: string | null;
  badge: string | null;
  image: string | null;
  brandName: string | null;
  inStock: boolean;
  isNewArrival: boolean;
};

export function CategoryProductCard({
  product,
  displayType = "GRID",
  fashion = false,
}: {
  product: StoreProduct;
  displayType?: string;
  fashion?: boolean;
}) {
  const price = Number(product.price);
  const compareAt = product.compareAtPrice
    ? Number(product.compareAtPrice)
    : null;
  const discount = discountPercent(price, compareAt);

  const hanger = displayType === "HANGER";
  const floating = displayType === "FLOATING";
  const room = displayType === "ROOM";
  const shelf = displayType === "SHELF";

  const animationClass = product.isNewArrival ? "is-new-arrival" : "";

  return (
    <article
      className={[
        "group min-w-0 jeeva-luxury-card",
        hanger || fashion ? "hanger-card" : "",
        floating ? "floating-item" : "",
        room ? "room-item" : "",
        shelf ? "shelf-product" : "",
        animationClass,
      ].filter(Boolean).join(" ")}
    >
      {fashion && <span className="jeeva-hanger-hook" aria-hidden="true" />}
      <Link href={`/products/${product.slug}`} className="block">
        <div className={`relative overflow-hidden ${fashion ? "aspect-[3/4] rounded-xl bg-[#eeece7]" : "aspect-[4/5] bg-[#171717]"} ${hanger ? "rounded-sm" : ""}`}>
          {product.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.image}
              alt={product.title}
              loading="lazy"
              className={`h-full w-full object-cover transition duration-700 group-hover:scale-105 ${hanger ? "hanger-product-image" : ""}`}
            />
          ) : (
            <div className="flex h-full items-center justify-center font-display text-5xl text-[#D4AF72]">
              {fashion ? <span className="text-xs text-neutral-400">Image coming soon</span> : product.title.charAt(0)}
            </div>
          )}

          <div className="absolute left-3 top-3 flex flex-wrap gap-2">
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
          <h3 className="mt-1 text-sm text-[#171717] transition group-hover:text-[#A17A3F]">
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
        </div>
      </Link>
    </article>
  );
}
