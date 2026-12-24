import { ProductGrid } from "@/components/store/ProductGrid";
import { defaultShareImages, defaultTwitterImages } from "@/lib/share-image";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicProductWhere } from "@/lib/catalog";
import { absoluteUrl, jsonLd } from "@/lib/seo";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
import { ProductPurchase } from "@/components/shop/ProductPurchase";
import DeliveryCheck from "@/components/shop/DeliveryCheck";
import { ProductCustomerActions } from "@/components/shop/ProductCustomerActions";
import { ProductReviews } from "@/components/shop/ProductReviews";
import { ProductQuestions } from "@/components/shop/ProductQuestions";
import BackInStockForm from "@/components/shop/BackInStockForm";
import { ProductPageEntrance } from "@/components/shop/ProductPageEntrance";
import TrustedSellerBadge from "@/components/store/TrustedSellerBadge";
import ReportButton from "@/components/shop/ReportButton";
import { cachedSellerRating } from "@/lib/seller-rating";
import DealCountdown from "@/components/shop/DealCountdown";
import { withDealPricing } from "@/lib/deals";
import { loadPricingContext, offerLabel, offersForProduct, priceLines } from "@/lib/pricing";
import { readSizeTable } from "@/lib/content-admin";
import { readRichContent, splitRichContent } from "@/lib/rich-content";
import { estimateDelivery } from "@/lib/delivery";
import { BuyBoxBadges, BuyBoxChecklist, BuyBoxIcons, BuyBoxOffer, ProductAccordions, SocialProof } from "@/components/shop/ProductBuyBoxExtras";
import SectionNav from "@/components/shop/SectionNav";
import { sectionId } from "@/components/shop/RichContent";
import RichContent from "@/components/shop/RichContent";
import RecentlyViewed, { TrackRecentlyViewed } from "@/components/shop/RecentlyViewed";
import ProductGallery from "@/components/shop/ProductGallery";
import LazySection from "@/components/ui/LazySection";
import { cardPhotos } from "@/lib/card-colors";

type ProductPageProps = { params: Promise<{ slug: string }>; searchParams?: Promise<{ color?: string | string[] }> };

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await db.product.findFirst({
    where: { slug, ...publicProductWhere },
    select: { title: true, description: true, metaTitle: true, metaDescription: true, media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1, select: { url: true } } },
  });
  if (!product) return { title: "Product not found", robots: { index: false } };
  const description = (product.metaDescription || product.description).replace(/\s+/g, " ").slice(0, 160);
  const image = product.media[0]?.url;
  return {
    title: product.metaTitle || product.title,
    description,
    alternates: { canonical: absoluteUrl(`/products/${slug}`) },
    openGraph: { type: "website", title: product.metaTitle || product.title, description, url: absoluteUrl(`/products/${slug}`), images: image ? [{ url: image }] : defaultShareImages },
    twitter: { card: "summary_large_image", title: product.metaTitle || product.title, description, images: image ? [image] : defaultTwitterImages },
  };
}

function formatINR(value: unknown) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value ?? 0));
}

export default async function ProductPage({ params, searchParams }: ProductPageProps) {
  const colorParam = (await searchParams)?.color;
  const initialColor = typeof colorParam === "string" ? colorParam.slice(0, 60) : null;
  const { slug } = await params;
  const product = await db.product.findFirst({ where: { slug, status: "ACTIVE", deletedAt: null, category: { isActive: true } } });
  if (!product) notFound();
  const soldBy = product.sellerId
    ? await db.seller.findFirst({ where: { id: product.sellerId, status: "ACTIVE" }, select: { id: true, businessName: true } })
    : null;
  const soldByTrusted = soldBy ? (await cachedSellerRating(soldBy.id).catch(() => null))?.trusted ?? false : false;
  const customer = await getCustomerSession();
  if (customer) {
    const recentView = await db.productView.findFirst({ where: { userId: customer.id, productId: product.id, viewedAt: { gte: new Date(Date.now() - 30 * 60 * 1000) } }, select: { id: true } });
    if (!recentView) await db.productView.create({ data: { userId: customer.id, productId: product.id } });
  }

  const [media, variants, brand, category, shipping, related] = await Promise.all([
    db.productMedia.findMany({ where: { productId: product.id }, orderBy: { sortOrder: "asc" } }),
    db.productVariant.findMany({ where: { productId: product.id, isActive: true }, orderBy: { sku: "asc" } }),
    product.brandId ? db.brand.findUnique({ where: { id: product.brandId }, select: { id: true, name: true } }) : Promise.resolve(null),
    db.category.findUnique({ where: { id: product.categoryId }, select: { id: true, name: true, slug: true, sizeGuide: true } }),
    db.shippingMethod.findFirst({ where: { isActive: true }, orderBy: { sortOrder: "asc" }, select: { price: true, freeAbove: true, minDays: true, maxDays: true } }),
    db.product.findMany({ where: { status: "ACTIVE", deletedAt: null, categoryId: product.categoryId, category: { isActive: true }, id: { not: product.id } }, orderBy: [{ isBestSeller: "desc" }, { salesCount: "desc" }], take: 4, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { colorName: true, colorHex: true, stock: true } } } }).then(async (rows) => rows.length >= 4 ? rows : [...rows, ...(await db.product.findMany({ where: { ...publicProductWhere, id: { notIn: [product.id, ...rows.map((r) => r.id)] } }, orderBy: [{ isBestSeller: "desc" }, { salesCount: "desc" }], take: 4 - rows.length, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { colorName: true, colorHex: true, stock: true } } } }))]),
  ]);

  const images = media.filter(item => item.type === "IMAGE" && item.url);
  const videos = media.filter(item => item.type === "VIDEO" && item.url);
  const availableStock = variants.reduce((total, variant) => total + variant.stock, 0);
  // A running deal or an approved seller offer changes the price shown here and charged at checkout
  // (same engine as the cart; the lower of the two applies, they never stack).
  const pricing = await loadPricingContext([product.id]);
  const unitLine = (value: { toString(): string }) => priceLines([{ productId: product.id, sellerId: product.sellerId, basePaise: Math.round(Number(value.toString()) * 100), quantity: 1 }], pricing).lines[0]!;
  const priceFor = (value: { toString(): string }) => (unitLine(value).unitPricePaise / 100).toFixed(2);
  const mainLine = unitLine(product.price);
  const deal = mainLine.source === "DEAL" ? pricing.deals.get(product.id) : undefined;
  const appliedOffer = mainLine.source === "SELLER_OFFER" ? offersForProduct(pricing, product.id, product.sellerId).find((offer) => offer.id === mainLine.offerId) : undefined;
  // Offers that need a bigger bag (minimum order) or give free delivery are mentioned, not pre-applied.
  const otherOffers = offersForProduct(pricing, product.id, product.sellerId).filter((offer) => offer.id !== mainLine.offerId && (offer.type === "FREE_SHIPPING" || offer.minOrderPaise > 0));
  const mappedVariants = variants.map(variant => {
    const price = priceFor(variant.price ?? product.price);
    const was = Math.max(Number(variant.compareAtPrice ?? product.compareAtPrice ?? 0), Number(variant.price ?? product.price));
    return { id: variant.id, sku: variant.sku, size: variant.size, colorName: variant.colorName, colorHex: variant.colorHex, price, compareAtPrice: was > Number(price) ? was.toFixed(2) : null, stock: variant.stock };
  });
  const basePrice = priceFor(product.price);
  const listCompareAt = product.compareAtPrice ? Number(product.compareAtPrice) : null;
  const compareAtPrice = mainLine.source !== "LIST" ? Math.max(Number(product.price), listCompareAt ?? 0) : listCompareAt;
  const relatedPriced = await withDealPricing(related);
  const sizeTable = readSizeTable(category?.sizeGuide?.table);
  const rich = splitRichContent(readRichContent(product.richContent));
  const savePercent = compareAtPrice !== null && compareAtPrice > Number(basePrice) ? Math.round(((compareAtPrice - Number(basePrice)) / compareAtPrice) * 100) : 0;
  // Usual delivery charge and window (default delivery option), before the shopper enters a PIN code.
  const deliveryWindow = shipping ? estimateDelivery(new Date(), shipping.minDays, shipping.maxDays) : null;
  const deliveryEstimate = shipping && deliveryWindow ? { earliest: deliveryWindow.earliest.toISOString(), latest: deliveryWindow.latest.toISOString(), shippingPrice: Number(shipping.price), freeAbove: shipping.freeAbove === null ? null : Number(shipping.freeAbove) } : null;
  // Sticky section menu: content sections the seller gave a menu label, then reviews.
  const navItems = rich.content.flatMap((block, index) => (block.nav ? [{ id: sectionId(index), label: block.nav }] : []));
  if (navItems.length) navItems.push({ id: "reviews", label: "Reviews" });
  const specs = product.specs && typeof product.specs === "object" ? Object.entries(product.specs as Record<string, unknown>) : [];

  // Product structured data: values come from the database, never invented.
  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: product.description.slice(0, 5000),
    sku: variants[0]?.sku,
    ...(images.length ? { image: images.slice(0, 6).map((item) => (item.url.startsWith("/") ? absoluteUrl(item.url) : item.url)) } : {}),
    ...(brand ? { brand: { "@type": "Brand", name: brand.name } } : {}),
    offers: {
      "@type": "Offer",
      url: absoluteUrl(`/products/${product.slug}`),
      priceCurrency: "INR",
      price: Number(basePrice).toFixed(2),
      availability: availableStock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      itemCondition: "https://schema.org/NewCondition",
    },
  };

  return <main className="min-h-screen bg-ivory text-onyx">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(productJsonLd) }} />
    <ProductPageEntrance>
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <nav className="mb-7 flex flex-wrap items-center gap-2 text-sm text-neutral-500">
        <Link href="/" className="transition hover:text-black">Home</Link><span>/</span>
        {category && <><Link href={`/category/${category.slug}`} className="transition hover:text-black">{category.name}</Link><span>/</span></>}
        <span className="max-w-[220px] truncate text-neutral-900">{product.title}</span>
      </nav>
      <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
        <section>
          <ProductGallery images={images.map((item)=>({ id: item.id, url: item.url, alt: item.alt||product.title }))}/>
          {videos.map(video=><video key={video.id} controls playsInline preload="metadata" className="mt-3 w-full bg-black" aria-label={video.alt||product.title}><source src={video.url}/></video>)}
        </section>
        <section id="buy-box" className="scroll-mt-28 lg:sticky lg:top-24 lg:h-fit">
          <div className="mb-5 flex flex-wrap gap-2">
            {product.isNewArrival&&<span className="rounded-full bg-onyx px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-white">New Arrival</span>}
            {product.isBestSeller&&<span className="rounded-full border border-[#9D9D9D] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#6E6E6E]">Best Seller</span>}
            {product.isFeatured&&<span className="rounded-full border border-neutral-300 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em]">Featured</span>}
            {product.badge&&<span className="rounded-full border border-neutral-300 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.18em]">{product.badge}</span>}
            {rich.badges&&<BuyBoxBadges items={rich.badges.items}/>}
          </div>
          {brand&&<p className="mb-2 text-xs font-semibold uppercase tracking-[0.24em] text-[#7E7E7E]">{brand.name}</p>}
          <h1 className="font-serif text-3xl leading-tight tracking-tight sm:text-4xl lg:text-5xl">{product.title}</h1>{soldBy && <p className="mt-2 text-sm text-neutral-600">Sold by <Link href={`/sellers/${soldBy.id}`} className="underline underline-offset-4 hover:text-[#7E7E7E]">{soldBy.businessName}</Link>{soldByTrusted && <TrustedSellerBadge className="ml-2 align-middle" />}</p>}
          <div className="mt-5 flex flex-wrap items-center gap-3"><span className="text-2xl font-medium">{formatINR(basePrice)}</span>
            {savePercent>0&&compareAtPrice!==null&&<><span className="text-base text-neutral-400 line-through">{formatINR(compareAtPrice)}</span><span className="jeeva-off-tag rounded-full px-3 py-1 text-[11px] uppercase tracking-[0.12em]">Save {savePercent}%</span></>}
          </div>
          {deal&&<DealCountdown endsAt={deal.endsAt.toISOString()} label={`${deal.name} · ${Math.round(deal.bps/100)}% off`}/>}
          {appliedOffer&&<p className="mt-3 inline-flex items-center gap-2 border border-[#9D9D9D]/50 bg-[#F6F6F6] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6E6E6E]">Seller offer · {offerLabel(appliedOffer)}</p>}
          {otherOffers.length>0&&<ul className="mt-3 space-y-1 text-xs text-[#6E6E6E]">{otherOffers.map((offer)=><li key={offer.id}>• {offer.type==="FREE_SHIPPING"?`${offerLabel(offer)}: applies when every item in your bag has a free-delivery offer`:`${offerLabel(offer)} from this seller: applied in your bag automatically`}</li>)}</ul>}
          <SocialProof ratingAvg={Number(product.ratingAvg)} ratingCount={product.ratingCount} sold={product.salesCount}/>
          {rich.icons&&<BuyBoxIcons items={rich.icons.items}/>}
          {rich.checklist&&<BuyBoxChecklist title={rich.checklist.title} items={rich.checklist.items}/>}
          <div className="my-7 h-px bg-neutral-200"/>
          {rich.offer&&<BuyBoxOffer text={rich.offer.text}/>}
          {availableStock>0?<ProductPurchase variants={mappedVariants} basePrice={basePrice} imageUrl={images[0]?.url ?? null} title={product.title} initialColor={initialColor} sizeStyle={rich.packCards?"cards":"buttons"} sizeTitle={rich.packCards?.title ?? null}/>:<BackInStockForm variants={mappedVariants} productTitle={product.title}/>}
          {availableStock>0&&<DeliveryCheck estimate={deliveryEstimate} itemPrice={Number(basePrice)} productId={product.id}/>}
          <ProductCustomerActions productId={product.id} title={product.title} slug={product.slug}/>
          <ProductAccordions items={[
            ...(product.description?[{ key: "details", title: "Product details", open: true, content: <p className="whitespace-pre-line">{product.description}</p> }]:[]),
            ...rich.accordions.map((item, index) => ({ key: `custom-${index}`, title: item.title, content: <p className="whitespace-pre-line">{item.text}</p> })),
            ...(category?.sizeGuide?[{ key: "size", title: `Size guide · ${category.sizeGuide.unit}`, content: <div className="overflow-x-auto"><p className="mb-3 text-sm text-neutral-800">{category.sizeGuide.title}</p>{sizeTable?<table className="w-full min-w-[320px] border-collapse text-left text-xs"><thead><tr>{sizeTable.columns.map((col,i)=><th key={i} className="border-b border-neutral-300 px-2 py-2 font-semibold uppercase tracking-wider">{col}</th>)}</tr></thead><tbody>{sizeTable.rows.map((row,r)=><tr key={r} className="border-b border-neutral-100">{row.map((cell,i)=><td key={i} className="px-2 py-2 text-neutral-700">{cell}</td>)}</tr>)}</tbody></table>:<p className="text-xs text-neutral-500">Measurements coming soon.</p>}</div> }]:[]),
            ...(specs.length?[{ key: "specs", title: "Specifications", content: <dl className="divide-y divide-neutral-200">{specs.map(([key,value])=><div key={key} className="flex justify-between gap-4 py-2.5 text-xs"><dt className="capitalize text-neutral-500">{key.replace(/([A-Z])/g," $1")}</dt><dd className="text-right text-neutral-800">{String(value)}</dd></div>)}</dl> }]:[]),
          ]}/>
          <div className="my-8 h-px bg-neutral-200"/>
          <div className="grid grid-cols-2 gap-4 text-xs text-neutral-600"><div className="border border-neutral-200 bg-white p-4"><p className="font-semibold uppercase tracking-wider text-neutral-900">Secure Shopping</p><p className="mt-2">Protected checkout experience</p></div><div className="border border-neutral-200 bg-white p-4"><p className="font-semibold uppercase tracking-wider text-neutral-900">JEEVA Quality</p><p className="mt-2">Carefully selected products</p></div></div>
          {category&&<p className="mt-7 text-xs text-neutral-500">Category: <Link href={`/category/${category.slug}`} className="font-medium text-neutral-900 underline underline-offset-4">{category.name}</Link></p>}
        </section>
      </div>
      <div className="mt-6 text-right"><ReportButton targetType="PRODUCT" targetId={product.id} label="Report this listing" /></div>
      <div className={navItems.length>=2?"mt-14":undefined}>
        {navItems.length>=2&&<SectionNav items={navItems}/>}
        <RichContent blocks={rich.content} productTitle={product.title}/>
        <div id="reviews" className="scroll-mt-36"><LazySection label="Reviews" minHeight={420}><ProductReviews productId={product.id}/></LazySection></div>
        <LazySection label="Questions" minHeight={260}><ProductQuestions productId={product.id}/></LazySection>
      </div>
      {related.length>0&&<section className="mt-20 border-t border-neutral-200 pt-12"><p className="text-[10px] uppercase tracking-[.25em] text-[#7E7E7E]">Complete the edit</p><h2 className="mt-3 font-serif text-3xl">You may also like</h2><div className="mt-9"><ProductGrid products={relatedPriced.map(item=>({id:item.id,title:item.title,slug:item.slug,price:item.price.toString(),compareAtPrice:item.compareAtPrice?.toString()??null,badge:item.badge,...cardPhotos(item.media,item.variants),brandName:item.brand?.name??null,inStock:item.variants.some((variant)=>variant.stock>0),isNewArrival:item.isNewArrival,ratingAvg:Number(item.ratingAvg),ratingCount:item.ratingCount}))}/></div></section>}
      <TrackRecentlyViewed slug={product.slug}/>
      <LazySection minHeight={1}><RecentlyViewed currentSlug={product.slug}/></LazySection>
    </div>
    </ProductPageEntrance>
  </main>;
}
