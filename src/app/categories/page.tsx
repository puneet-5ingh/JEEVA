import type { Metadata } from "next";
import { defaultShareImages, defaultTwitterImages } from "@/lib/share-image";
import { absoluteUrl } from "@/lib/seo";
import { loadShopCatalogue } from "@/lib/shop-catalogue";
import ShopAllExplorer from "@/components/shop/ShopAllExplorer";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Shop all",
  description: "Every JEEVA piece in one place.",
  alternates: { canonical: absoluteUrl("/categories") },
  openGraph: { type: "website", url: absoluteUrl("/categories"), title: "Shop all", description: "Every product from every JEEVA seller, in one place.", images: defaultShareImages },
  twitter: { card: "summary_large_image", title: "Shop all", description: "Every product from every JEEVA seller, in one place.", images: defaultTwitterImages },
};

/** Shop all: every live product, with instant advanced filters and a grid-size switch. */
export default async function ShopAllPage() {
  const items = await loadShopCatalogue();
  return (
    <main id="main-content" className="min-h-screen bg-ivory">
      <div className="px-2 pb-16 pt-8 sm:px-4 sm:pt-12">
        <h1 className="mb-5 px-1 text-[32px] font-semibold leading-none tracking-tight text-[#0A0A0A] sm:text-[44px]">Shop all</h1>
        <ShopAllExplorer items={items} />
      </div>
    </main>
  );
}
