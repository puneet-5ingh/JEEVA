import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { FashionRunway } from "@/components/shop/FashionRunway";
import { FashionBoutiqueRail } from "@/components/shop/FashionBoutiqueRail";
import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/seo";

type PageProps = { params: Promise<{ slug: string }> };
const INR = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
type CategoryStudio = { categoryHero:{enabled:boolean;eyebrow:string;title:string;description:string;showProductCount:boolean;showDisplayType:boolean}; fashionRail: { enabled:boolean; mode:"RUNWAY"|"BOUTIQUE_RAIL"; title:string; eyebrow:string; description:string; useAllProducts:boolean; productIds:string[] }; heroEyebrow:string; arrivalsEyebrow:string; arrivalsTitle:string; arrivalsDescription:string; allEyebrow:string; allTitlePrefix:string; allDescription:string; emptyTitle:string; emptyDescription:string; showBreadcrumb:boolean; showSubcategoryLinks:boolean; showProductCounts:boolean };
const DEFAULT_CATEGORY_STUDIO:CategoryStudio = { categoryHero:{enabled:false,eyebrow:"Discover JEEVA",title:"",description:"",showProductCount:true,showDisplayType:true}, fashionRail:{enabled:true,mode:"RUNWAY",title:"New Arrivals",eyebrow:"JEEVA · The boutique edit",description:"Discover the latest pieces, presented one look at a time.",useAllProducts:true,productIds:[]}, heroEyebrow:"Discover JEEVA",arrivalsEyebrow:"Just landed",arrivalsTitle:"New Arrivals",arrivalsDescription:"The latest additions to this collection.",allEyebrow:"The complete collection",allTitlePrefix:"All",allDescription:"Explore every available product in this category.",emptyTitle:"Coming soon",emptyDescription:"Products for this collection will appear here.",showBreadcrumb:true,showSubcategoryLinks:true,showProductCounts:true };
async function loadCategoryStudio():Promise<CategoryStudio>{try{const row=await db.siteSetting.findUnique({where:{key:"storefront.studio"}});const value=row?.value&&typeof row.value==="object"&&!Array.isArray(row.value)?row.value as {category?:Partial<CategoryStudio>}:{};return {...DEFAULT_CATEGORY_STUDIO,...value.category,categoryHero:{...DEFAULT_CATEGORY_STUDIO.categoryHero,...value.category?.categoryHero},fashionRail:{...DEFAULT_CATEGORY_STUDIO.fashionRail,...value.category?.fashionRail}};}catch{return DEFAULT_CATEGORY_STUDIO;}}
const DISPLAY_CLASSES: Record<string, string> = { GRID: "experience-grid", HANGER: "experience-hanger", FLOATING: "experience-floating", ROOM: "experience-room", SHELF: "experience-shelf", EDITORIAL: "experience-editorial" };
function formatPrice(value: unknown) { const amount = Number(value); return Number.isFinite(amount) ? INR.format(amount) : "Price unavailable"; }

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const category = await db.category.findFirst({ where: { slug, isActive: true }, select: { name: true, bannerUrl: true } });
  if (!category) return { title: "Category not found", robots: { index: false, follow: true } };
  const description = `Shop ${category.name} at JEEVA.`;
  const images = category.bannerUrl ? [{ url: category.bannerUrl, alt: category.name }] : undefined;
  return {
    title: `${category.name}`,
    description,
    alternates: { canonical: absoluteUrl(`/category/${slug}`) },
    openGraph: { type: "website", url: absoluteUrl(`/category/${slug}`), title: category.name, description, ...(images ? { images } : {}) },
    twitter: { card: "summary_large_image", title: category.name, description, ...(images ? { images: images.map((image) => image.url) } : {}) },
  };
}

export default async function CategoryPage({ params }: PageProps) {
  const { slug } = await params;
  const studio = await loadCategoryStudio();
  const category = await db.category.findFirst({ where: { slug, isActive: true }, include: { children: { where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } } });
  if (!category) notFound();
  // Include every descendant so parent collections (e.g. Fashion) aggregate products
  // from nested groups such as Men > Shirts without changing product ownership.
  const categoryIds = [category.id];
  let frontier = [category.id];
  while (frontier.length > 0) {
    const descendants = await db.category.findMany({
      where: { parentId: { in: frontier }, isActive: true },
      select: { id: true },
    });
    frontier = descendants.map((item) => item.id).filter((id) => !categoryIds.includes(id));
    categoryIds.push(...frontier);
  }
  const products = await db.product.findMany({ where: { categoryId: { in: categoryIds }, status: "ACTIVE", deletedAt: null }, orderBy: [{ isNewArrival: "desc" }, { isFeatured: "desc" }, { createdAt: "desc" }] });
  const productIds = products.map((product) => product.id);
  const brandIds = [...new Set(products.map((product) => product.brandId).filter((id): id is string => Boolean(id)))];
  const [media, variants, brands] = await Promise.all([
    db.productMedia.findMany({ where: { productId: { in: productIds } }, orderBy: { sortOrder: "asc" } }),
    db.productVariant.findMany({ where: { productId: { in: productIds }, isActive: true }, orderBy: { sku: "asc" } }),
    db.brand.findMany({ where: { id: { in: brandIds } }, select: { id: true, name: true } }),
  ]);
  const mediaByProduct = new Map<string, typeof media>();
  for (const item of media) { const current = mediaByProduct.get(item.productId) ?? []; current.push(item); mediaByProduct.set(item.productId, current); }
  const variantsByProduct = new Map<string, typeof variants>();
  for (const variant of variants) { const current = variantsByProduct.get(variant.productId) ?? []; current.push(variant); variantsByProduct.set(variant.productId, current); }
  const brandById = new Map(brands.map((brand) => [brand.id, brand]));
  const displayProducts = products.map((product) => ({ ...product, media: mediaByProduct.get(product.id) ?? [], variants: variantsByProduct.get(product.id) ?? [], brand: product.brandId ? brandById.get(product.brandId) ?? null : null }));
  const newArrivals = displayProducts.filter((product) => product.isNewArrival);
  const curatedNewArrivals = studio.fashionRail.useAllProducts
    ? newArrivals
    : studio.fashionRail.productIds.map((id) => newArrivals.find((product) => product.id === id)).filter((product): product is typeof newArrivals[number] => Boolean(product));
  const clothingCategory = /(clothes|clothing|apparel|fashion|men|women|kids|kurta|shirt|t-?shirt|jeans|wear)/i.test(`${category.slug} ${category.name}`);
  const effectiveDisplayType = clothingCategory ? "HANGER" : category.displayType;
  const displayClass = DISPLAY_CLASSES[effectiveDisplayType] ?? "experience-grid";
  const inStockCount = displayProducts.filter((product) => product.variants.some((variant) => variant.stock > 0)).length;

  const renderCards = (items: typeof displayProducts) => items.map((product) => {
    const image = product.media.find((item) => item.type === "IMAGE")?.url;
    const inStock = product.variants.some((variant) => variant.stock > 0);
    const cardClass = ["category-product-card", "jeeva-luxury-card", effectiveDisplayType === "HANGER" ? "hanger-card" : "", effectiveDisplayType === "FLOATING" ? "floating-item" : "", effectiveDisplayType === "ROOM" ? "room-item" : "", effectiveDisplayType === "SHELF" ? "shelf-product" : "", product.isNewArrival ? "is-new-arrival" : ""].filter(Boolean).join(" ");
    return <article key={product.id} className={cardClass}>
      {effectiveDisplayType === "HANGER" && <span className="jeeva-hanger-hook" aria-hidden="true" />}
      <Link href={`/products/${product.slug}`} className="group block">
        <div className="relative aspect-[3/4] overflow-hidden rounded-xl bg-[#eeece7]">
          {image ? <img src={image} alt={product.title} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-[1.04]" /> : <div className="flex h-full items-center justify-center text-xs text-neutral-400">Image coming soon</div>}
          <div className="absolute left-3 top-3 flex flex-col items-start gap-2">
            {product.isNewArrival && <span className="bg-neutral-950 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider text-white">New arrival</span>}
            {product.isBestSeller && <span className="bg-white px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider text-neutral-900">Best seller</span>}
            {product.isFeatured && <span className="bg-[#d8c39a] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider text-neutral-950">Featured</span>}
          </div>
          {!inStock && <span className="absolute bottom-3 left-3 bg-white/90 px-3 py-2 text-[9px] uppercase tracking-wider text-neutral-700">Out of stock</span>}
        </div>
        <div className="pt-4">
          {product.brand?.name && <p className="text-[10px] uppercase tracking-[0.16em] text-neutral-500">{product.brand.name}</p>}
          <h3 className="mt-1 line-clamp-2 text-sm font-medium text-neutral-900">{product.title}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-2"><span className="text-sm font-semibold">{formatPrice(product.price)}</span>
            {product.compareAtPrice && Number(product.compareAtPrice) > Number(product.price) && <span className="text-xs text-neutral-400 line-through">{formatPrice(product.compareAtPrice)}</span>}
          </div>
        </div>
      </Link>
    </article>;
  });

  return <main className="min-h-screen bg-[#faf9f6] text-neutral-950">
    
    {studio.categoryHero.enabled && <section className="relative overflow-hidden border-b border-neutral-200 bg-[#f0eee8]">
      {category.bannerUrl && <div className="absolute inset-0 bg-cover bg-center opacity-20" style={{ backgroundImage: `url("${category.bannerUrl}")` }} />}
      <div className="relative mx-auto max-w-7xl px-5 py-16 sm:py-24"><p className="text-xs font-semibold uppercase tracking-[0.3em] text-neutral-500">{studio.categoryHero.eyebrow}</p><h1 className="mt-4 max-w-4xl text-4xl font-light tracking-tight sm:text-6xl">{studio.categoryHero.title || category.heroTitle || category.name}</h1><p className="mt-5 max-w-2xl text-sm leading-7 text-neutral-600 sm:text-base">{studio.categoryHero.description || category.heroDescription || category.description || `Explore the ${category.name} collection at JEEVA.`}</p><div className="mt-7 flex flex-wrap gap-3 text-xs uppercase tracking-wider text-neutral-500">{studio.categoryHero.showProductCount && <span>{displayProducts.length} products</span>}{studio.categoryHero.showProductCount && studio.categoryHero.showDisplayType && <span>·</span>}{studio.categoryHero.showDisplayType && <span>{effectiveDisplayType} experience</span>}</div></div>
    </section>}

    {newArrivals.length > 0 && (clothingCategory && studio.fashionRail.enabled ? (studio.fashionRail.mode === "BOUTIQUE_RAIL" ? <FashionBoutiqueRail products={curatedNewArrivals.map((product) => ({ id: product.id, title: product.title, slug: product.slug, price: product.price.toString(), compareAtPrice: product.compareAtPrice?.toString() ?? null, image: product.media.find((item) => item.type === "IMAGE")?.url ?? null, brandName: product.brand?.name ?? null, inStock: product.variants.some((variant) => variant.stock > 0) }))} settings={studio.fashionRail} /> : <FashionRunway products={curatedNewArrivals.map((product) => ({ id: product.id, title: product.title, slug: product.slug, price: product.price.toString(), compareAtPrice: product.compareAtPrice?.toString() ?? null, image: product.media.find((item) => item.type === "IMAGE")?.url ?? null, brandName: product.brand?.name ?? null, inStock: product.variants.some((variant) => variant.stock > 0) }))} settings={studio.fashionRail} />) : <section className="mx-auto max-w-7xl px-5 pt-12 sm:pt-16"><div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#a17a3f]">{studio.arrivalsEyebrow} · {category.name}</p><h2 className="mt-2 text-3xl font-light sm:text-4xl">{studio.arrivalsTitle}</h2><p className="mt-2 text-sm text-neutral-500">{studio.arrivalsDescription}</p></div><span className="text-xs text-neutral-500">{newArrivals.length} new pieces</span></div><div className={`category-experience ${displayClass} ${category.animationStyle === "NONE" ? "animation-none" : ""}`}><div className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">{renderCards(newArrivals)}</div></div></section>)}
    {studio.showSubcategoryLinks && category.children.length > 0 && <nav className="border-b border-neutral-200 bg-white"><div className="mx-auto flex max-w-7xl gap-3 overflow-x-auto px-5 py-4"><Link href={`/category/${category.slug}`} className="shrink-0 rounded-full border border-neutral-900 bg-neutral-900 px-4 py-2 text-xs text-white">All {category.name}</Link>{category.children.map((child) => <Link key={child.id} href={`/category/${child.slug}`} className="shrink-0 rounded-full border border-neutral-300 px-4 py-2 text-xs text-neutral-700 transition hover:border-neutral-900 hover:text-neutral-950">{child.name}</Link>)}</div></nav>}
    <section className="mx-auto max-w-7xl px-5 py-12 sm:py-16"><div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-neutral-500">{studio.allEyebrow}</p><h2 className="mt-2 text-3xl font-light sm:text-4xl">{studio.allTitlePrefix} {category.name}</h2><p className="mt-2 text-sm text-neutral-500">{studio.allDescription}</p></div><p className="text-xs text-neutral-500">{studio.showProductCounts ? `${displayProducts.length} products · ${inStockCount} in stock` : ""}</p></div>
      {displayProducts.length === 0 ? <div className="rounded-2xl border border-dashed border-neutral-300 bg-white px-6 py-20 text-center"><h3 className="text-xl font-light">{studio.emptyTitle}</h3><p className="mt-2 text-sm text-neutral-500">{studio.emptyDescription}</p><Link href="/" className="mt-6 inline-block border-b border-neutral-900 pb-1 text-xs uppercase tracking-wider">Continue shopping</Link></div> : <div className={`category-experience ${displayClass} ${category.animationStyle === "NONE" ? "animation-none" : ""}`}><div className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">{renderCards(displayProducts)}</div></div>}
    </section>
  </main>;
}
