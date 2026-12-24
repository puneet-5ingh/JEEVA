import { brand } from "@/config/brand";

/**
 * Default link-preview images. The animated GIF comes first; most apps (WhatsApp, Facebook, LinkedIn, X)
 * show its first frame, which is a complete card on its own. The PNG is the still fallback.
 */
export const defaultShareImages = [
  { url: "/og/jeeva-marketplace.gif", width: 1200, height: 630, type: "image/gif", alt: brand.seo.ogImageAlt },
  { url: "/og/jeeva-marketplace.png", width: 1200, height: 630, type: "image/png", alt: brand.seo.ogImageAlt },
];

/** X/Twitter cards are still images, so they get the PNG. */
export const defaultTwitterImages = [{ url: "/og/jeeva-marketplace.png", alt: brand.seo.ogImageAlt }];
