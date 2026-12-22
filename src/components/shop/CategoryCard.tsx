import { CategoryProductCard } from "@/components/shop/CategoryProductCard";
import type { CategoryCardData } from "@/lib/category-products";

/** Category product card: the shared JEEVA card (same look and hover as New Arrivals). */
export default function CategoryCard({ product, displayType }: { product: CategoryCardData; displayType: string }) {
  const badge = product.isBestSeller ? "Best seller" : product.isFeatured ? "Featured" : null;
  return <CategoryProductCard product={{ ...product, badge }} displayType={displayType} />;
}
