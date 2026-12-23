import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  // Indexing is opt-in: only the real production site sets ALLOW_INDEXING=true,
  // so staging/preview/local never appear in search results.
  if (process.env.NODE_ENV !== "production" || process.env.ALLOW_INDEXING !== "true") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/account", "/checkout", "/cart", "/track", "/wishlist", "/design-system", "/product-preview", "/search?"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
