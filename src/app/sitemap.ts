import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { publicProductWhere } from "@/lib/catalog";
import { absoluteUrl } from "@/lib/seo";

// Built when requested (not at build time, which has neither the site address nor the database),
// so every link uses the live domain and new products appear straight away. Reads only public catalogue data.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/categories"), changeFrequency: "weekly", priority: 0.8 },
    { url: absoluteUrl("/collections/new-arrivals"), changeFrequency: "daily", priority: 0.8 },
    { url: absoluteUrl("/collections/best-sellers"), changeFrequency: "weekly", priority: 0.7 },
    { url: absoluteUrl("/sale"), changeFrequency: "daily", priority: 0.7 },
    { url: absoluteUrl("/about"), changeFrequency: "monthly", priority: 0.4 },
    { url: absoluteUrl("/how-it-works"), changeFrequency: "monthly", priority: 0.4 },
    { url: absoluteUrl("/contact"), changeFrequency: "monthly", priority: 0.3 },
    ...["privacy-policy", "terms", "shipping-policy", "return-refund-policy"].map((slug) => ({ url: absoluteUrl(`/policies/${slug}`), changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
  try {
    const [products, categories] = await Promise.all([
      db.product.findMany({ where: { ...publicProductWhere, isDemo: false }, select: { slug: true, updatedAt: true }, orderBy: { updatedAt: "desc" }, take: 45000 }),
      db.category.findMany({ where: { isActive: true }, select: { slug: true } }),
    ]);
    return [
      ...fixed,
      ...categories.map((c) => ({ url: absoluteUrl(`/category/${c.slug}`), changeFrequency: "weekly" as const, priority: 0.7 })),
      ...products.map((p) => ({ url: absoluteUrl(`/products/${p.slug}`), lastModified: p.updatedAt, changeFrequency: "weekly" as const, priority: 0.6 })),
    ];
  } catch {
    // Database unavailable: still serve the static pages rather than failing.
    return fixed;
  }
}
