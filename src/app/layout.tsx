import type { Metadata, Viewport } from "next";
import { defaultShareImages, defaultTwitterImages } from "@/lib/share-image";
import { brand } from "@/config/brand";
import { siteUrl } from "@/lib/seo";
import { StoreChrome } from "@/components/store/StoreChrome";
import { getOwnerSession } from "@/lib/owner-auth";
import { absoluteUrl, jsonLd } from "@/lib/seo";
import { Cormorant_Garamond, Instrument_Sans, Syne } from "next/font/google";
import LiquidLens from "@/components/store/LiquidLens";
import SmoothScroll from "@/components/store/SmoothScroll";
import "./globals.css";

// Brand typefaces, bundled with the site at build time (no font requests to other sites from shoppers' browsers).
const displayFont = Cormorant_Garamond({ subsets: ["latin"], weight: ["400", "500", "600"], style: ["normal", "italic"], display: "swap", variable: "--font-display-web" });
const sansFont = Instrument_Sans({ subsets: ["latin"], display: "swap", variable: "--font-sans-web" });
const wordmarkFont = Syne({ subsets: ["latin"], weight: ["800"], display: "swap", variable: "--font-wordmark-web" });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${brand.name} — ${brand.tagline}`, template: `%s | ${brand.name}` },
  description: brand.seo.description,
  applicationName: brand.name,
  keywords: [...brand.seo.keywords],
  openGraph: { type: "website", siteName: brand.name, locale: "en_IN", url: absoluteUrl("/"), title: brand.seo.ogTitle, description: brand.seo.ogDescription, images: defaultShareImages },
  twitter: { card: "summary_large_image", title: brand.seo.ogTitle, description: brand.seo.ogDescription, images: defaultTwitterImages },
};
export const viewport: Viewport = { themeColor: "#0A0A0A", width: "device-width", initialScale: 1 };

// The Admin Portal link is shown only to a fully signed-in owner; everyone else sees no admin link.
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const owner = await getOwnerSession();
  // Structured data gives search engines the store's name, logo, contact details and search entry point.
  const structuredData = jsonLd({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": absoluteUrl("/#organization"),
        name: brand.name,
        url: absoluteUrl("/"),
        logo: absoluteUrl("/icon.svg"),
        description: brand.description,
        contactPoint: [{ "@type": "ContactPoint", telephone: "+91 1324061426", email: "the.jeeva.store@gmail.com", contactType: "customer support", areaServed: "IN", availableLanguage: ["English", "Hindi"] }],
      },
      {
        "@type": "WebSite",
        "@id": absoluteUrl("/#website"),
        url: absoluteUrl("/"),
        name: brand.name,
        inLanguage: "en-IN",
        publisher: { "@id": absoluteUrl("/#organization") },
        potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: absoluteUrl("/search?q={search_term_string}") }, "query-input": "required name=search_term_string" },
      },
    ],
  });
  return <html lang="en" className={`${displayFont.variable} ${sansFont.variable} ${wordmarkFont.variable} jeeva-fonts`}><body className="font-sans"><LiquidLens /><SmoothScroll /><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredData }} /><StoreChrome isOwner={Boolean(owner)}>{children}</StoreChrome></body></html>;
}
