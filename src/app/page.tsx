import Link from "next/link";
import { db } from "@/lib/db";
import { unstable_cache } from "next/cache";
import { brand } from "@/config/brand";
import { publicProductWhere } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { HeroAmbience, HeroScrollCue, HeroTiltCard } from "@/components/store/HeroLuxe";
import { ProductGrid } from "@/components/store/ProductGrid";
import { ShowcaseRail3D, TEST_TSHIRT_MODELS } from "@/components/shop/ShowcaseRail3D";
import type { StoreProduct } from "@/components/shop/CategoryProductCard";
import { withDealPricing } from "@/lib/deals";
import PromoBanners from "@/components/store/PromoBanners";
import HomeDeals from "@/components/store/HomeDeals";
import RecentlyViewed from "@/components/shop/RecentlyViewed";
import LazySection from "@/components/ui/LazySection";
import { cardPhotos } from "@/lib/card-colors";
import { sizedImage } from "@/lib/media-paths";

export const dynamic = "force-dynamic";

type HomeHero = { enabled:boolean; eyebrow:string; title:string; description:string; primaryLabel:string; primaryHref:string; secondaryLabel:string; secondaryHref:string; imageUrl:string; imageAlt:string; imageEyebrow:string; imageCaption:string; imageFooter:string; theme:"dark"|"ivory" };
const DEFAULT_HERO: HomeHero = { enabled:true, eyebrow:"The JEEVA collection · India", title:brand.tagline, description:brand.description, primaryLabel:"Explore the collection", primaryHref:"/categories", secondaryLabel:"Discover new arrivals", secondaryHref:"/collections/new-arrivals", imageUrl:"", imageAlt:"JEEVA featured collection", imageEyebrow:"A quieter kind of statement", imageCaption:"The art of considered living", imageFooter:"Est. JEEVA", theme:"dark" };
async function loadHero():Promise<HomeHero>{ try { const row=await db.siteSetting.findUnique({where:{key:"store.home-hero"}}); if(!row?.value||typeof row.value!=="object"||Array.isArray(row.value))return DEFAULT_HERO; const d=row.value as Partial<HomeHero>; return {...DEFAULT_HERO,...d,enabled:d.enabled!==false,theme:d.theme==="ivory"?"ivory":"dark"}; } catch { return DEFAULT_HERO; } }


type Studio = { homepage: { trustBarEnabled:boolean; trustItems:{heading:string;sub:string}[]; categoriesEnabled:boolean; categoriesEyebrow:string; categoriesTitle:string; arrivalsEnabled:boolean; arrivalsEyebrow:string; arrivalsTitle:string; arrivalsDescription:string; bestSellersEnabled:boolean; bestSellersEyebrow:string; bestSellersTitle:string; bestSellersDescription:string; featuredEnabled:boolean; featuredEyebrow:string; featuredTitle:string; closingEnabled:boolean; closingEyebrow:string; closingTitle:string; closingDescription:string; closingButtonLabel:string; closingButtonHref:string } };
const DEFAULT_STUDIO:Studio = { homepage:{trustBarEnabled:true,trustItems:[{heading:"Curated edits",sub:"Considered collections"},{heading:"Secure checkout",sub:"Protected payments"},{heading:"Delivery updates",sub:"Track your order"},{heading:"Made for India",sub:"INR pricing"}],categoriesEnabled:true,categoriesEyebrow:"Explore JEEVA",categoriesTitle:"Shop by category",arrivalsEnabled:true,arrivalsEyebrow:"Just arrived",arrivalsTitle:"The latest edit",arrivalsDescription:"Fresh pieces selected for the season.",bestSellersEnabled:true,bestSellersEyebrow:"Loved at JEEVA",bestSellersTitle:"Best sellers",bestSellersDescription:"The pieces customers return to.",featuredEnabled:true,featuredEyebrow:"The JEEVA selection",featuredTitle:"Featured pieces",closingEnabled:true,closingEyebrow:"The art of unique living",closingTitle:"Make every choice feel like your own.",closingDescription:"Explore thoughtful pieces and discover a more personal expression of style. Find the details that make everyday living distinctly yours.",closingButtonLabel:"Discover JEEVA",closingButtonHref:"/categories"} };
async function loadStudio():Promise<Studio>{ try { const row=await db.siteSetting.findUnique({where:{key:"storefront.studio"}}); if(!row?.value||typeof row.value!=="object"||Array.isArray(row.value))return DEFAULT_STUDIO; const value=row.value as {homepage?:Partial<Studio["homepage"]>}; return {homepage:{...DEFAULT_STUDIO.homepage,...value.homepage,trustItems:Array.isArray(value.homepage?.trustItems)?value.homepage.trustItems:DEFAULT_STUDIO.homepage.trustItems}}; } catch { return DEFAULT_STUDIO; } }

async function loadHomeData() {
  try {
    const [categories, arrivals, bestSellers, featured] = await Promise.all([
      db.category.findMany({ where: { isActive: true, parentId: null }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], take: 6, select: { id: true, name: true, slug: true, imageUrl: true, bannerUrl: true } }),
      db.product.findMany({ where: { ...publicProductWhere, isNewArrival: true }, orderBy: { createdAt: "desc" }, take: 8, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { stock: true, colorName: true, colorHex: true } } } }),
      db.product.findMany({ where: { ...publicProductWhere, OR: [{ isBestSeller: true }, { salesCount: { gt: 0 } }] }, orderBy: [{ isBestSeller: "desc" }, { salesCount: "desc" }, { createdAt: "desc" }], take: 8, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { stock: true, colorName: true, colorHex: true } } } }),
      db.product.findMany({ where: { ...publicProductWhere, isFeatured: true }, orderBy: { createdAt: "desc" }, take: 4, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 12 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { stock: true, colorName: true, colorHex: true } } } }),
    ]);
    const map = (items: typeof arrivals): StoreProduct[] => items.map((item) => ({ id: item.id, title: item.title, slug: item.slug, price: item.price.toString(), compareAtPrice: item.compareAtPrice?.toString() ?? null, badge: item.badge, ...cardPhotos(item.media, item.variants), brandName: item.brand?.name ?? null, inStock: item.variants.some((variant) => variant.stock > 0), isNewArrival: item.isNewArrival }));
    const [arrivalsPriced, bestPriced, featuredPriced] = await Promise.all([withDealPricing(arrivals), withDealPricing(bestSellers), withDealPricing(featured)]);
    return { categories, arrivals: map(arrivalsPriced), bestSellers: map(bestPriced), featured: map(featuredPriced), error: "" };
  } catch {
    return { categories: [], arrivals: [], bestSellers: [], featured: [], error: "The collection is temporarily unavailable. Please refresh in a moment." };
  }
}

// The home page is shared by every visitor: its data is built at most once a minute instead of on
// every visit. Saving the home hero or Storefront Studio refreshes it at once (tag "storefront-home").
const HOME_CACHE = { revalidate: 60, tags: ["storefront-home"] };
// A failed load is never cached: it throws here and the page falls back to an uncached attempt.
const cachedHomeData = unstable_cache(async () => { const data = await loadHomeData(); if (data.error) throw new Error(data.error); return data; }, ["home-data-v1"], HOME_CACHE);
const cachedHero = unstable_cache(loadHero, ["home-hero-v1"], HOME_CACHE);
const cachedStudio = unstable_cache(loadStudio, ["home-studio-v1"], HOME_CACHE);

export default async function HomePage() {
  const [data, hero, studio] = await Promise.all([cachedHomeData().catch(() => loadHomeData()), cachedHero(), cachedStudio()]);
  const heroDark = hero.theme === "dark";
  // With a hero photo the image fills the whole hero (cinematic); without one, the gold artwork shows.
  const heroPhoto = hero.imageUrl ? sizedImage(hero.imageUrl, 2000) : null;
  return <main id="main-content">
    {hero.enabled && <section className={"relative isolate overflow-hidden " + (heroDark ? "bg-onyx text-ivory" : "bg-[#E8E8E8] text-onyx")}>
      {heroPhoto ? <>
        <div aria-hidden="true" className="absolute inset-0 -z-10 overflow-hidden"><img src={heroPhoto} alt="" fetchPriority="high" className="jeeva-kenburns h-full w-full object-cover"/></div>
        <div aria-hidden="true" className={"absolute inset-0 -z-10 "+(heroDark?"bg-[rgba(10,10,10,.62)] lg:bg-transparent lg:bg-[linear-gradient(90deg,rgba(10,10,10,.94)_0%,rgba(10,10,10,.78)_36%,rgba(10,10,10,.3)_68%,rgba(10,10,10,.12)_100%)]":"bg-[rgba(240,240,240,.8)] lg:bg-transparent lg:bg-[linear-gradient(90deg,rgba(240,240,240,.96)_0%,rgba(240,240,240,.82)_38%,rgba(240,240,240,.25)_70%,rgba(240,240,240,0)_100%)]")}/>
        <div aria-hidden="true" className={"absolute inset-0 -z-10 "+(heroDark?"bg-[linear-gradient(0deg,rgba(10,10,10,.75)_0%,rgba(10,10,10,0)_32%,rgba(10,10,10,0)_80%,rgba(10,10,10,.45)_100%)]":"bg-[linear-gradient(0deg,rgba(232,232,232,.7)_0%,rgba(232,232,232,0)_30%)]")}/>
        <HeroAmbience dark={heroDark} glow={false}/>
      </> : <>
        {heroDark ? <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_72%_28%,rgba(217,217,217,.2),transparent_42%),linear-gradient(115deg,#0A0A0A_0%,#1c1c1c_55%,#2b2b2b_100%)]"/> : <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_75%_24%,rgba(157,157,157,.18),transparent_44%),linear-gradient(115deg,#F0F0F0_0%,#E8E8E8_58%,#D9D9D9_100%)]"/>}
      <HeroAmbience dark={heroDark}/>
        <div className="absolute -right-20 top-10 -z-10 h-[420px] w-[420px] rounded-full border border-gold/15 sm:right-[8%] sm:h-[620px] sm:w-[620px]"/><div aria-hidden="true" className="jeeva-orbit pointer-events-none absolute -right-20 top-10 -z-10 h-[420px] w-[420px] sm:right-[8%] sm:h-[620px] sm:w-[620px]"><span className="absolute left-1/2 top-0 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gold shadow-[0_0_16px_4px_rgba(217,217,217,.55)]"/></div><div className="absolute -right-8 top-24 -z-10 h-[300px] w-[300px] rounded-full border border-gold/10 sm:right-[12%] sm:top-32 sm:h-[470px] sm:w-[470px]"/>
      </>}
      <Container className={"grid items-center gap-12 py-20 sm:py-28 lg:grid-cols-[1.1fr_.9fr] "+(heroPhoto?"min-h-[640px] sm:min-h-[760px]":"min-h-[590px] sm:min-h-[680px]")}>
        <div className="max-w-2xl"><Reveal><p className={"text-[10px] uppercase tracking-[0.38em] "+(heroDark?"text-gold-soft":"text-gold-deep")}>{hero.eyebrow}</p></Reveal><Reveal delay={0.08}><h1 className={"mt-7 font-display text-6xl font-normal leading-[.98] sm:text-7xl lg:text-[88px] jeeva-gold-text"+(heroDark?"":" jeeva-gold-text-ivory")}>{hero.title}</h1></Reveal><Reveal delay={0.16}><p className={"mt-7 max-w-lg text-sm leading-7 sm:text-base "+(heroDark?"text-ivory/60":"text-onyx/60")}>{hero.description}</p></Reveal><Reveal delay={0.24}><div className="mt-10 flex flex-wrap gap-3"><Link href={hero.primaryHref} className="jeeva-gold-button inline-flex min-h-12 items-center justify-center rounded-full px-7 text-[10px] font-semibold uppercase tracking-[0.2em] text-onyx">{hero.primaryLabel}<span className="ml-3">↗</span></Link><Link href={hero.secondaryHref} className={"inline-flex min-h-12 items-center justify-center rounded-full border px-7 text-[10px] uppercase tracking-[0.2em] backdrop-blur-sm transition "+(heroDark?"border-white/30 text-white hover:border-gold hover:text-gold":"border-onyx/30 text-onyx hover:border-gold-deep hover:text-gold-deep")}>{hero.secondaryLabel}</Link></div></Reveal><div className={"mt-14 flex flex-wrap gap-x-8 gap-y-3 border-t pt-6 text-[9px] uppercase tracking-[0.2em] "+(heroDark?"border-white/10 text-ivory/45":"border-onyx/15 text-onyx/45")}><span>Thoughtful design</span><span>Curated collections</span><span>Made for everyday distinction</span></div></div>
        {heroPhoto ? <Reveal delay={0.3} className="hidden self-end justify-self-end lg:block"><div className={"relative max-w-[300px] overflow-hidden border px-7 py-6 backdrop-blur-md "+(heroDark?"border-gold/30 bg-black/35 text-ivory":"border-gold-deep/30 bg-white/45 text-onyx")}><span aria-hidden="true" className="absolute left-0 top-0 h-px w-12 bg-gold"/><p className="text-[9px] uppercase tracking-[0.34em] text-gold">{hero.imageEyebrow}</p><p className="mt-3 font-display text-2xl italic leading-snug">{hero.imageCaption}</p><p className={"mt-4 text-[9px] uppercase tracking-[0.22em] "+(heroDark?"text-ivory/55":"text-onyx/55")}>{hero.imageFooter}</p><span aria-hidden="true" className="jeeva-buybar-shine"/></div></Reveal> : <Reveal delay={0.18} className="hidden lg:block"><HeroTiltCard><div className="relative mx-auto aspect-[4/5] w-full max-w-[420px] overflow-hidden border border-gold/25 bg-gradient-to-br from-[#2f5e4e] via-[#143c30] to-[#050505] p-3"><div className="relative flex h-full flex-col justify-between border border-gold/20 p-8"><p className="text-[9px] uppercase tracking-[0.35em] text-gold">{hero.imageEyebrow}</p><div className="text-center"><div className="mx-auto mb-8 h-px w-20 bg-gold/70"/>{<p className="jeeva-gold-text font-display text-8xl leading-none text-[#D5D5D5]">J.</p>}<p className="mt-5 text-[9px] uppercase tracking-[0.42em] text-white/75">{hero.imageCaption}</p></div><div className="flex items-end justify-between text-[9px] uppercase tracking-[0.2em] text-white/70"><span>{hero.imageFooter}</span><span>01 / 04</span></div></div><span aria-hidden="true" className="jeeva-buybar-shine"/></div></HeroTiltCard></Reveal>}
      </Container>
      <HeroScrollCue dark={heroDark}/>
    </section>}
    {studio.homepage.trustBarEnabled && (
    <section className="border-b border-onyx/10 bg-white"><Container className="grid grid-cols-2 gap-5 py-7 text-center sm:grid-cols-4 sm:py-8">{studio.homepage.trustItems.map(({heading,sub})=><div key={heading} className="border-r border-onyx/10 last:border-0"><p className="text-[9px] uppercase tracking-[0.18em]">{heading}</p><p className="mt-1 text-[10px] text-onyx/45">{sub}</p></div>)}</Container></section>
    
    )}
    <PromoBanners placement="HOME_PROMO" />
    <HomeDeals />
    <LazySection minHeight={1}><RecentlyViewed title="Continue browsing" onHome /></LazySection>
    {studio.homepage.categoriesEnabled && (
    <section className="bg-ivory py-16 sm:py-24"><Container><div className="mb-10 flex flex-wrap items-end justify-between gap-5"><div><p className="text-[9px] uppercase tracking-[0.32em] text-gold-deep">{studio.homepage.categoriesEyebrow}</p><h2 className="mt-3 font-display text-4xl sm:text-5xl">{studio.homepage.categoriesTitle}</h2></div><Link href="/categories" className="rounded-full border border-onyx/15 bg-white px-4 py-2 text-[9px] uppercase tracking-[0.2em] transition hover:border-gold-deep hover:text-gold-deep">View all categories ↗</Link></div>{data.categories.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.categories.map((category,index)=><Link key={category.id} href={`/category/${category.slug}`} className="group relative min-h-[230px] overflow-hidden rounded-2xl bg-onyx shadow-[0_24px_50px_-34px_rgba(10,10,10,.7)]">{category.bannerUrl||category.imageUrl ? <img src={category.bannerUrl||category.imageUrl||""} alt={category.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-65 transition duration-700 group-hover:scale-105 group-hover:opacity-80"/>:<div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_25%,rgba(217,217,217,.3),transparent_40%),linear-gradient(135deg,#2b2b2b,#0A0A0A)]"/>}<div className="absolute inset-0 bg-gradient-to-t from-onyx/90 via-onyx/10 to-transparent"/><div className="absolute bottom-0 left-0 right-0 p-6 text-white"><p className="text-[8px] uppercase tracking-[0.3em] text-gold">Collection 0{index+1}</p><h3 className="mt-2 font-display text-3xl">{category.name}</h3><span className="mt-4 inline-flex rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-[9px] uppercase tracking-[0.2em] text-white/85 backdrop-blur-sm transition group-hover:border-gold/70 group-hover:text-gold-soft">Explore edit ↗</span></div></Link>)}</div>:<p className="border border-onyx/10 bg-white p-7 text-sm text-onyx/60">Categories will appear here once activated in the JEEVA admin panel.</p>}</Container></section>
    
    )}
    {studio.homepage.arrivalsEnabled && (
    <section className="bg-white py-16 sm:py-24"><Container><div className="mb-10 flex flex-wrap items-end justify-between gap-5"><div><p className="text-[9px] uppercase tracking-[0.32em] text-gold-deep">{studio.homepage.arrivalsEyebrow}</p><h2 className="mt-3 font-display text-4xl sm:text-5xl">{studio.homepage.arrivalsTitle}</h2><p className="mt-3 text-sm text-onyx/50">{studio.homepage.arrivalsDescription}</p></div><Link href="/collections/new-arrivals" className="rounded-full border border-onyx/15 bg-white px-4 py-2 text-[9px] uppercase tracking-[0.2em] transition hover:border-gold-deep hover:text-gold-deep">Shop new arrivals ↗</Link></div>{data.error?<p className="border border-onyx/10 bg-ivory p-6 text-sm">{data.error}</p>:<ProductGrid products={data.arrivals} emptyTitle="New arrivals are on their way"/>}</Container></section>
    
    )}
    {(() => {
      // 3D showcase: real New Arrivals when there are enough; otherwise clearly
      // labelled test models, only when explicitly enabled for visual testing.
      const real = data.arrivals.filter((p) => p.image).map((p) => ({ id: p.id, title: p.title, href: `/products/${p.slug}`, price: p.price, image: p.image, brandName: p.brandName, isNewArrival: true }));
      const items = real.length >= 3 ? real : process.env.SHOWCASE_TEST_MODELS === "true" ? TEST_TSHIRT_MODELS : [];
      return items.length ? <LazySection label="Showcase" minHeight={560}><ShowcaseRail3D items={items} eyebrow={studio.homepage.arrivalsEyebrow} title={real.length >= 3 ? "The new arrivals, in motion" : "Showcase preview (test models)"} /></LazySection> : null;
    })()}
    {studio.homepage.bestSellersEnabled && (
    <section className="bg-emerald-soft py-16 sm:py-24"><Container><div className="mb-10 flex flex-wrap items-end justify-between gap-5"><div><p className="text-[9px] uppercase tracking-[0.32em] text-gold-deep">{studio.homepage.bestSellersEyebrow}</p><h2 className="mt-3 font-display text-4xl sm:text-5xl">{studio.homepage.bestSellersTitle}</h2><p className="mt-3 text-sm text-onyx/55">{studio.homepage.bestSellersDescription}</p></div><Link href="/collections/best-sellers" className="rounded-full border border-onyx/15 bg-white px-4 py-2 text-[9px] uppercase tracking-[0.2em] transition hover:border-gold-deep hover:text-gold-deep">Shop best sellers ↗</Link></div><ProductGrid products={data.bestSellers} emptyTitle="A best-selling edit is coming soon"/></Container></section>
    
    )}
    {studio.homepage.featuredEnabled && data.featured.length > 0 && (<section className="bg-white py-16 sm:py-24"><Container><div className="mb-10"><p className="text-[9px] uppercase tracking-[0.32em] text-gold-deep">{studio.homepage.featuredEyebrow}</p><h2 className="mt-3 font-display text-4xl sm:text-5xl">{studio.homepage.featuredTitle}</h2></div><ProductGrid products={data.featured}/></Container></section>)}
    {studio.homepage.closingEnabled && (
    <section className="relative isolate overflow-hidden border-t border-[#CCCCCC] bg-[#E4E4E4] py-10 text-onyx sm:py-14 lg:py-16">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-1/2 h-[300px] w-[300px] -translate-y-1/2 rounded-full border border-[#9D9D9D]/20 sm:-left-16 sm:h-[420px] sm:w-[420px]" />
      <Container className="relative grid items-center gap-8 lg:grid-cols-[1.15fr_.85fr] lg:gap-12">
        <div className="max-w-2xl">
          <p className="flex items-center gap-3 text-[9px] font-semibold uppercase tracking-[0.34em] text-[#7A7A7A]"><span className="h-px w-9 bg-[#7A7A7A]" /> {studio.homepage.closingEyebrow}</p>
          <h2 className="mt-4 font-display text-3xl font-normal leading-[1.05] tracking-[-0.035em] sm:text-4xl lg:text-[52px]">{studio.homepage.closingTitle}</h2>
          <p className="mt-4 max-w-lg text-xs leading-6 text-onyx/60 sm:text-sm">{studio.homepage.closingDescription}</p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <Link href={studio.homepage.closingButtonHref} className="group inline-flex min-h-11 items-center gap-6 rounded-full bg-onyx px-6 text-[9px] font-semibold uppercase tracking-[0.22em] text-ivory transition duration-300 hover:bg-[#737373]">{studio.homepage.closingButtonLabel} <span aria-hidden="true" className="text-base transition-transform duration-300 group-hover:translate-x-1">↗</span></Link>
            <span className="text-[9px] uppercase tracking-[0.2em] text-onyx/45">Find your kind of unique</span>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-[320px]">
          <div className="relative aspect-[5/4] overflow-hidden rounded-2xl bg-gradient-to-br from-[#262626] via-[#141414] to-[#050505] p-3 text-ivory shadow-[0_24px_54px_-20px_rgba(10,10,10,.55)] sm:p-4">
            <div aria-hidden="true" className="absolute -right-20 -top-28 h-[190px] w-[190px] rounded-full border border-[#A7A7A7]/35" />
            <div aria-hidden="true" className="absolute -right-8 -top-16 h-[260px] w-[260px] rounded-full border border-[#A7A7A7]/20" />
            <div className="relative flex h-full flex-col justify-between rounded-xl border border-white/10 p-4 sm:p-5">
              <div className="flex items-center justify-between text-[8px] uppercase tracking-[0.28em] text-ivory/50"><span>JEEVA / EDITION 01</span><span className="text-[#B7B7B7]">India</span></div>
              <div className="text-center"><p className="font-display text-[76px] leading-[.8] text-[#B7B7B7] sm:text-[88px]">J.</p><div className="mx-auto mt-4 h-px w-12 bg-[#A7A7A7]/70" /><p className="mt-3 text-[7px] uppercase tracking-[0.3em] text-ivory/65">A world of considered choices</p></div>
              <div className="flex items-end justify-between"><span className="text-[8px] uppercase tracking-[0.24em] text-ivory/40">Style · Living · You</span><span className="font-display text-2xl italic text-[#B7B7B7]">Be distinct.</span></div>
            </div>
          </div>
          <p className="mt-3 text-right text-[7px] uppercase tracking-[0.24em] text-onyx/40">Thoughtfully curated. Made to be yours.</p>
        </div>
      </Container>
    </section>
  
    )}
    </main>;
}
