import { CategoryProductCard, type StoreProduct } from "@/components/shop/CategoryProductCard";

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
  return <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 lg:gap-y-12">{products.map((product) => <CategoryProductCard key={product.id} product={product}/>)}</div>;
}
