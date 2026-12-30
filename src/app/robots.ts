import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

// Read ALLOW_INDEXING when robots.txt is requested, not when the site is built: the build has no
// .env.production, so a built-in robots.txt would keep blocking Google even after the switch is turned on.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  // Indexing is opt-in: only the real production site sets ALLOW_INDEXING=true,
  // so staging/preview/local never appear in search results.
  if (process.env.NODE_ENV !== "production" || process.env.ALLOW_INDEXING !== "true") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  return {
    rules: [
      // Catalogue scrapers and SEO crawlers (polite ones obey this; the rest are refused by the middleware).
      { userAgent: ["Bytespider", "AhrefsBot", "SemrushBot", "MJ12bot", "DotBot", "BLEXBot", "DataForSeoBot", "MegaIndex", "PetalBot", "serpstatbot", "Barkrowler"], disallow: "/" },
      {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/account", "/checkout", "/cart", "/track", "/wishlist", "/design-system", "/product-preview", "/search?"],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
