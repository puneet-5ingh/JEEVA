"use client";

import { useEffect, useMemo, useState } from "react";
import ProductGallery from "@/components/shop/ProductGallery";
import { ProductPurchase } from "@/components/shop/ProductPurchase";
import DeliveryCheck, { type DeliveryEstimate } from "@/components/shop/DeliveryCheck";
import { BuyBoxBadges, BuyBoxChecklist, BuyBoxIcons, BuyBoxOffer, ProductAccordions } from "@/components/shop/ProductBuyBoxExtras";
import SectionNav from "@/components/shop/SectionNav";
import RichContent, { sectionId } from "@/components/shop/RichContent";
import { blockText, blockVideos, richBlockSchema, splitRichContent, MAX_RICH_BLOCKS, type RichBlock } from "@/lib/rich-content";
import { hasOffPlatformContact } from "@/lib/listing-checks";
import { PREVIEW_MESSAGE, PREVIEW_READY, readPreviewData, type ProductPreviewData } from "@/lib/product-preview";

const SECTION_NAMES: Record<string, string> = {
  badges: "Badges", icons: "Icon row", checklist: "Tick checklist", offer: "Offer strip", pack_cards: "Pack cards", accordion: "Collapsible sections",
  before_after: "Before / after", feature: "Feature with photo", highlights: "Highlights", image: "Full-width image", story: "Story", videos: "Video reels",
  comparison: "Comparison table", steps: "Steps", faq: "FAQ", cta: "Closing banner",
};

function inr(value: unknown) {
  const number = Number(value);
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number.isFinite(number) ? number : 0);
}

/** Validates each premium section on its own, so finished ones show while others are still being filled in. */
function previewBlocks(raw: unknown, sellerMode: boolean) {
  const blocks: RichBlock[] = [];
  const notes: string[] = [];
  const seen = new Set<string>();
  if (!Array.isArray(raw)) return { blocks, notes };
  raw.slice(0, MAX_RICH_BLOCKS + 5).forEach((item, index) => {
    const type = item && typeof item === "object" ? String((item as { type?: unknown }).type ?? "") : "";
    const name = `${index + 1}. ${SECTION_NAMES[type] ?? "Section"}`;
    if (index >= MAX_RICH_BLOCKS) { notes.push(`${name}: only ${MAX_RICH_BLOCKS} sections are allowed.`); return; }
    const parsed = richBlockSchema.safeParse(item);
    if (!parsed.success) { notes.push(`${name}: ${parsed.error.issues[0]?.message ?? "not finished yet"}`); return; }
    const block = parsed.data;
    if (hasOffPlatformContact(blockText(block))) { notes.push(`${name}: phone numbers, emails and links are not allowed — this will be refused on save.`); return; }
    if (sellerMode && blockVideos(block).length) { notes.push(`${name}: video sections are added by JEEVA only.`); return; }
    if (["badges", "icons", "checklist", "offer", "pack_cards"].includes(block.type)) {
      if (seen.has(block.type)) { notes.push(`${name}: only one is allowed.`); return; }
      seen.add(block.type);
    }
    blocks.push(block);
  });
  return { blocks, notes };
}

/**
 * The product page as the form currently describes it. Layout follows src/app/products/[slug]/page.tsx;
 * keep the two in step when the product page changes.
 */
export default function ProductPreviewClient({ estimate }: { estimate: DeliveryEstimate | null }) {
  const [data, setData] = useState<ProductPreviewData | null>(null);

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const message = event.data as { type?: unknown; data?: unknown } | null;
      if (!message || message.type !== PREVIEW_MESSAGE) return;
      setData(readPreviewData(message.data));
    }
    window.addEventListener("message", receive);
    if (window.parent !== window) window.parent.postMessage({ type: PREVIEW_READY }, window.location.origin);
    return () => window.removeEventListener("message", receive);
  }, []);

  const view = useMemo(() => {
    if (!data) return null;
    const { blocks, notes } = previewBlocks(data.richContent, data.sellerMode);
    const rich = splitRichContent(blocks);
    const variants = data.variants.map((variant, index) => ({
      id: `preview-${index}`,
      sku: `PREVIEW-${index + 1}`,
      size: variant.size || null,
      colorName: variant.colorName || null,
      colorHex: variant.colorHex || null,
      price: variant.price || null,
      compareAtPrice: variant.compareAtPrice || null,
      stock: variant.stock,
    }));
    const price = Number(data.price) || 0;
    const compareAt = Number(data.compareAtPrice) || 0;
    const savePercent = compareAt > price && price > 0 ? Math.round(((compareAt - price) / compareAt) * 100) : 0;
    const navItems = rich.content.flatMap((block, index) => (block.nav ? [{ id: sectionId(index), label: block.nav }] : []));
    if (navItems.length) navItems.push({ id: "reviews", label: "Reviews" });
    const variantKey = variants.map((variant) => `${variant.size}|${variant.colorName}|${variant.stock > 0 ? 1 : 0}`).join(",");
    return { notes, rich, variants, price, compareAt, savePercent, navItems, variantKey, inStock: variants.some((variant) => variant.stock > 0) };
  }, [data]);

  if (!data || !view) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#faf9f6] p-8 text-center">
        <div>
          <p className="font-serif text-3xl tracking-[0.3em] text-[#171717]">JEEVA</p>
          <p className="mt-4 text-xs uppercase tracking-[0.2em] text-neutral-500">Live preview appears here as you fill in the product form.</p>
        </div>
      </main>
    );
  }

  const { rich } = view;
  const title = data.title.trim() || "Your product title";
  return (
    <main className="min-h-screen bg-[#faf9f6] text-[#171717]">
      <header className="jeeva-store-header sticky top-0 z-40 border-b border-[#b99a68]/40 bg-[#0b0a09] text-[#f5f0e7]">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <span className="text-[9px] uppercase tracking-[0.24em] text-[#d9bd8d]/80">Preview</span>
          <span className="font-serif text-2xl tracking-[0.32em]">JEEVA</span>
          <span className="text-[9px] uppercase tracking-[0.24em] text-[#f5f0e7]/50">Not live</span>
        </div>
      </header>
      {view.notes.length > 0 && (
        <details role="status" className="group border-b border-amber-300/60 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 sm:px-6 lg:px-8">
          <summary className="mx-auto flex max-w-7xl cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
            <span><strong className="font-semibold">{view.notes.length} {view.notes.length === 1 ? "section is" : "sections are"} not shown yet</strong> — finish {view.notes.length === 1 ? "it" : "them"} in the form</span>
            <span className="shrink-0 underline underline-offset-2 group-open:hidden">Why?</span><span className="hidden shrink-0 underline underline-offset-2 group-open:inline">Hide</span>
          </summary>
          <ul className="mx-auto mt-2 max-w-7xl list-disc space-y-1 pl-5">{view.notes.map((note) => <li key={note}>{note}</li>)}</ul>
        </details>
      )}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <nav className="mb-7 flex flex-wrap items-center gap-2 text-sm text-neutral-500"><span>Home</span><span>/</span><span className="max-w-[220px] truncate text-neutral-900">{title}</span></nav>
        <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
          <section>
            <ProductGallery key={data.images.join("|")} images={data.images.map((url, index) => ({ id: `img-${index}`, url, alt: title }))} />
            {data.videos.map((url) => <video key={url} controls playsInline preload="metadata" className="mt-3 w-full bg-black" aria-label={title}><source src={url} /></video>)}
          </section>
          <section id="buy-box" className="scroll-mt-28 lg:sticky lg:top-24 lg:h-fit">
            <div className="mb-5 flex flex-wrap gap-2">
              {data.isNewArrival && <span className="bg-black px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white">New Arrival</span>}
              {data.isBestSeller && <span className="border border-[#b89b62] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#8a6b34]">Best Seller</span>}
              {data.isFeatured && <span className="border border-neutral-300 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em]">Featured</span>}
              {data.badge.trim() && <span className="border border-neutral-300 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em]">{data.badge.trim()}</span>}
              {rich.badges && <BuyBoxBadges items={rich.badges.items} />}
            </div>
            {data.brandName && <p className="mb-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#9a7b46]">{data.brandName}</p>}
            <h1 className="font-serif text-3xl leading-tight tracking-tight sm:text-4xl lg:text-5xl">{title}</h1>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <span className="text-2xl font-medium">{view.price > 0 ? inr(view.price) : "₹—"}</span>
              {view.savePercent > 0 && <><span className="text-base text-neutral-400 line-through">{inr(view.compareAt)}</span><span className="rounded-full bg-[#f3e3c6] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6f5426]">Save {view.savePercent}%</span></>}
            </div>
            {rich.icons && <BuyBoxIcons items={rich.icons.items} />}
            {rich.checklist && <BuyBoxChecklist title={rich.checklist.title} items={rich.checklist.items} />}
            <div className="my-7 h-px bg-neutral-200" />
            {rich.offer && <BuyBoxOffer text={rich.offer.text} />}
            {view.variants.length === 0 ? (
              <p className="border border-dashed border-neutral-300 bg-white p-4 text-sm text-neutral-500">Add at least one variant (size, colour, stock) to show the buy options.</p>
            ) : view.inStock ? (
              <ProductPurchase key={view.variantKey} preview variants={view.variants} basePrice={String(view.price)} imageUrl={data.images[0] ?? null} title={title} sizeStyle={rich.packCards ? "cards" : "buttons"} sizeTitle={rich.packCards?.title ?? null} />
            ) : (
              <p className="border border-dashed border-neutral-300 bg-white p-4 text-sm text-neutral-600">No stock yet. Add stock to a variant to see the size, colour and Add to bag options here. With no stock, shoppers see a “Notify me when back” form.</p>
            )}
            {view.inStock && <DeliveryCheck estimate={estimate} itemPrice={view.price} />}
            <ProductAccordions items={[
              ...(data.description.trim() ? [{ key: "details", title: "Product details", open: true, content: <p className="whitespace-pre-line">{data.description}</p> }] : []),
              ...rich.accordions.map((item, index) => ({ key: `custom-${index}`, title: item.title, content: <p className="whitespace-pre-line">{item.text}</p> })),
              ...(data.specs.length ? [{ key: "specs", title: "Specifications", content: <dl className="divide-y divide-neutral-200">{data.specs.map(([key, value]) => <div key={key} className="flex justify-between gap-4 py-2.5 text-xs"><dt className="capitalize text-neutral-500">{key}</dt><dd className="text-right text-neutral-800">{value}</dd></div>)}</dl> }] : []),
            ]} />
          </section>
        </div>
        <div className={view.navItems.length >= 2 ? "mt-14" : undefined}>
          {view.navItems.length >= 2 && <SectionNav key={view.navItems.map((item) => item.label).join("|")} items={view.navItems} />}
          <RichContent blocks={rich.content} productTitle={title} />
          <section id="reviews" className="scroll-mt-36 mt-20 border-t border-neutral-200 pt-12">
            <p className="text-[10px] uppercase tracking-[.25em] text-[#9a7b46]">Customer feedback</p>
            <h2 className="mt-3 font-serif text-3xl">Reviews</h2>
            <p className="mt-4 text-sm text-neutral-500">Customer reviews and photos appear here once shoppers review this product.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
