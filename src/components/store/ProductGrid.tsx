import { CategoryProductCard, PRODUCT_GRID_CLASS, type StoreProduct } from "@/components/shop/CategoryProductCard";

export function ProductGrid({
  products,
  emptyTitle = "The collection is taking shape",
  emptyMessage = "Please check back soon for the next JEEVA edit.",
}: {
  products: StoreProduct[];
  emptyTitle?: string;
  emptyMessage?: string;
}) {
  if (!products.length) return <div className="border border-onyx/10 bg-white px-6 py-16 text-center"><p className="font-display text-3xl">{emptyTitle}</p><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-onyx/55">{emptyMessage}</p></div>;
  return <div className={PRODUCT_GRID_CLASS}>{products.map((product) => <CategoryProductCard key={product.id} product={product} />)}</div>;
}
