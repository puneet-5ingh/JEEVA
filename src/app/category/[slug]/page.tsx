import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { FashionRunway } from "@/components/shop/FashionRunway";
import { FashionBoutiqueRail } from "@/components/shop/FashionBoutiqueRail";
import type { Metadata } from "next";
import { absoluteUrl } from "@/lib/seo";
import { CATEGORY_PAGE_SIZE, categoryTreeIds, countCategoryProducts, loadCategoryCards } from "@/lib/category-products";
import CategoryCard from "@/components/shop/CategoryCard";
import CategoryInfiniteGrid from "@/components/shop/CategoryInfiniteGrid";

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
  // Only the first page of products is rendered here; the rest load as the shopper scrolls
  // (CategoryInfiniteGrid). Parents include every descendant group (e.g. Fashion > Men > Shirts).
  const categoryIds = await categoryTreeIds(category.id);
  const [firstPage, counts, newArrivals] = await Promise.all([
    loadCategoryCards(categoryIds, { take: CATEGORY_PAGE_SIZE }),
    countCategoryProducts(categoryIds),
    loadCategoryCards(categoryIds, { newArrivalsOnly: true, take: 60 }),
  ]);
  const curatedNewArrivals = studio.fashionRail.useAllProducts
    ? newArrivals
    : studio.fashionRail.productIds.map((id) => newArrivals.find((product) => product.id === id)).filter((product): product is typeof newArrivals[number] => Boolean(product));
  const clothingCategory = /(clothes|clothing|apparel|fashion|men|women|kids|kurta|shirt|t-?shirt|jeans|wear)/i.test(`${category.slug} ${category.name}`);
  const effectiveDisplayType = clothingCategory ? "HANGER" : category.displayType;
  const displayClass = DISPLAY_CLASSES[effectiveDisplayType] ?? "experience-grid";
  const railProducts = curatedNewArrivals.map((product) => ({ id: product.id, title: product.title, slug: product.slug, price: product.price, compareAtPrice: product.compareAtPrice, image: product.image, brandName: product.brandName, inStock: product.inStock }));

  return <main className="min-h-screen bg-ivory text-neutral-950">
    
    {studio.categoryHero.enabled && <section className="relative overflow-hidden border-b border-neutral-200 bg-[#f0eee8]">
      {category.bannerUrl && <div className="absolute inset-0 bg-cover bg-center opacity-20" style={{ backgroundImage: `url("${category.bannerUrl}")` }} />}
      <div className="relative mx-auto max-w-7xl px-5 py-16 sm:py-24"><p className="text-xs font-semibold uppercase tracking-[0.3em] text-neutral-500">{studio.categoryHero.eyebrow}</p><h1 className="mt-4 max-w-4xl text-4xl font-light tracking-tight sm:text-6xl">{studio.categoryHero.title || category.heroTitle || category.name}</h1><p className="mt-5 max-w-2xl text-sm leading-7 text-neutral-600 sm:text-base">{studio.categoryHero.description || category.heroDescription || category.description || `Explore the ${category.name} collection at JEEVA.`}</p><div className="mt-7 flex flex-wrap gap-3 text-xs uppercase tracking-wider text-neutral-500">{studio.categoryHero.showProductCount && <span>{counts.total} products</span>}{studio.categoryHero.showProductCount && studio.categoryHero.showDisplayType && <span>·</span>}{studio.categoryHero.showDisplayType && <span>{effectiveDisplayType} experience</span>}</div></div>
    </section>}

    {newArrivals.length > 0 && (clothingCategory && studio.fashionRail.enabled ? (studio.fashionRail.mode === "BOUTIQUE_RAIL" ? <FashionBoutiqueRail products={railProducts} settings={studio.fashionRail} /> : <FashionRunway products={railProducts} settings={studio.fashionRail} />) : <section className="mx-auto max-w-7xl px-5 pt-12 sm:pt-16"><div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#7E7E7E]">{studio.arrivalsEyebrow} · {category.name}</p><h2 className="mt-2 text-3xl font-light sm:text-4xl">{studio.arrivalsTitle}</h2><p className="mt-2 text-sm text-neutral-500">{studio.arrivalsDescription}</p></div><span className="text-xs text-neutral-500">{newArrivals.length} new pieces</span></div><div className={`category-experience ${displayClass} ${category.animationStyle === "NONE" ? "animation-none" : ""}`}><div className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4">{newArrivals.map((product) => <CategoryCard key={product.id} product={product} displayType={effectiveDisplayType} />)}</div></div></section>)}
    {studio.showSubcategoryLinks && category.children.length > 0 && <nav aria-label="Sections" className="sticky top-12 z-30 px-2 py-2 sm:top-14 sm:px-4"><div className="jeeva-liquid mx-auto flex max-w-7xl gap-1 overflow-x-auto rounded-full p-1.5 [scrollbar-width:none]"><Link href={`/category/${category.slug}`} className="shrink-0 rounded-full bg-[#0A0A0A] px-4 py-2 text-xs text-white">All {category.name}</Link>{category.children.map((child) => <Link key={child.id} href={`/category/${child.slug}`} className="shrink-0 rounded-full px-4 py-2 text-xs text-[#333333] transition-colors duration-200 hover:bg-[#0A0A0A] hover:text-white">{child.name}</Link>)}</div></nav>}
    <section className="mx-auto max-w-7xl px-5 py-12 sm:py-16"><div className="mb-8 flex flex-wrap items-end justify-between gap-4"><div><p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-neutral-500">{studio.allEyebrow}</p><h2 className="mt-2 text-3xl font-light sm:text-4xl">{studio.allTitlePrefix} {category.name}</h2><p className="mt-2 text-sm text-neutral-500">{studio.allDescription}</p></div><p className="text-xs text-neutral-500">{studio.showProductCounts ? `${counts.total} products · ${counts.inStock} in stock` : ""}</p></div>
      {counts.total === 0 ? <div className="rounded-2xl border border-dashed border-neutral-300 bg-white px-6 py-20 text-center"><h3 className="text-xl font-light">{studio.emptyTitle}</h3><p className="mt-2 text-sm text-neutral-500">{studio.emptyDescription}</p><Link href="/" className="mt-6 inline-block border-b border-neutral-900 pb-1 text-xs uppercase tracking-wider">Continue shopping</Link></div> : <div className={`category-experience ${displayClass} ${category.animationStyle === "NONE" ? "animation-none" : ""}`}><CategoryInfiniteGrid slug={category.slug} initial={firstPage} total={counts.total} displayType={effectiveDisplayType} /></div>}
    </section>
  </main>;
}
