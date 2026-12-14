import type { Metadata, Viewport } from "next";
import { brand } from "@/config/brand";
import { siteUrl } from "@/lib/seo";
import { StoreChrome } from "@/components/store/StoreChrome";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: `${brand.name} — ${brand.tagline}`, template: `%s | ${brand.name}` },
  description: brand.description,
  applicationName: brand.name,
  openGraph: { type: "website", siteName: brand.name, title: `${brand.name} — ${brand.tagline}`, description: brand.description },
};
export const viewport: Viewport = { themeColor: "#090909", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className="jeeva-fonts"><body className="font-sans"><StoreChrome>{children}</StoreChrome></body></html>;
}
