import Link from "next/link";
import { db } from "@/lib/db";
import { brand } from "@/config/brand";
import { publicProductWhere } from "@/lib/catalog";
import { Container } from "@/components/ui/Container";
import { Reveal } from "@/components/ui/Reveal";
import { ProductGrid } from "@/components/store/ProductGrid";
import type { StoreProduct } from "@/components/shop/CategoryProductCard";

export const dynamic = "force-dynamic";

async function loadHomeData() {
  try {
    const [categories, arrivals, bestSellers, featured] = await Promise.all([
      db.category.findMany({ where: { isActive: true, parentId: null }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], take: 6, select: { id: true, name: true, slug: true, imageUrl: true, bannerUrl: true } }),
      db.product.findMany({ where: { ...publicProductWhere, isNewArrival: true }, orderBy: { createdAt: "desc" }, take: 8, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { stock: true } } } }),
      db.product.findMany({ where: { ...publicProductWhere, OR: [{ isBestSeller: true }, { salesCount: { gt: 0 } }] }, orderBy: [{ isBestSeller: "desc" }, { salesCount: "desc" }, { createdAt: "desc" }], take: 8, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { stock: true } } } }),
      db.product.findMany({ where: { ...publicProductWhere, isFeatured: true }, orderBy: { createdAt: "desc" }, take: 4, include: { media: { where: { type: "IMAGE" }, orderBy: { sortOrder: "asc" }, take: 1 }, brand: { select: { name: true } }, variants: { where: { isActive: true }, select: { stock: true } } } }),
    ]);
    const map = (items: typeof arrivals): StoreProduct[] => items.map((item) => ({ id: item.id, title: item.title, slug: item.slug, price: item.price.toString(), compareAtPrice: item.compareAtPrice?.toString() ?? null, badge: item.badge, image: item.media[0]?.url ?? null, brandName: item.brand?.name ?? null, inStock: item.variants.some((variant) => variant.stock > 0), isNewArrival: item.isNewArrival }));
    return { categories, arrivals: map(arrivals), bestSellers: map(bestSellers), featured: map(featured), error: "" };
  } catch {
    return { categories: [], arrivals: [], bestSellers: [], featured: [], error: "The collection is temporarily unavailable. Please refresh in a moment." };
  }
}

export default async function HomePage() {
  const data = await loadHomeData();
  return <main id="main-content">
    <section className="relative isolate overflow-hidden bg-onyx text-ivory">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_72%_28%,rgba(212,175,114,.2),transparent_42%),linear-gradient(115deg,#090909_0%,#171717_55%,#29231a_100%)]" />
      <div className="absolute -right-20 top-10 -z-10 h-[420px] w-[420px] rounded-full border border-gold/15 sm:right-[8%] sm:h-[620px] sm:w-[620px]"/><div className="absolute -right-8 top-24 -z-10 h-[300px] w-[300px] rounded-full border border-gold/10 sm:right-[12%] sm:top-32 sm:h-[470px] sm:w-[470px]"/>
      <Container className="grid min-h-[590px] items-center gap-12 py-20 sm:min-h-[680px] sm:py-28 lg:grid-cols-[1.1fr_.9fr]">
        <div className="max-w-2xl"><Reveal><p className="text-[10px] uppercase tracking-[0.38em] text-gold">The JEEVA collection · India</p></Reveal><Reveal delay={0.08}><h1 className="mt-7 font-display text-6xl font-normal leading-[.98] sm:text-7xl lg:text-[88px]">{brand.tagline}</h1></Reveal><Reveal delay={0.16}><p className="mt-7 max-w-lg text-sm leading-7 text-ivory/60 sm:text-base">{brand.description}</p></Reveal><Reveal delay={0.24}><div className="mt-10 flex flex-wrap gap-3"><Link href="/categories" className="inline-flex min-h-12 items-center justify-center bg-gold px-7 text-[10px] font-semibold uppercase tracking-[0.2em] text-onyx transition hover:bg-gold-soft">Explore the collection <span className="ml-3">↗</span></Link><Link href="/collections/new-arrivals" className="inline-flex min-h-12 items-center justify-center border border-white/30 px-7 text-[10px] uppercase tracking-[0.2em] text-white transition hover:border-gold hover:text-gold">Discover new arrivals</Link></div></Reveal><div className="mt-14 flex flex-wrap gap-x-8 gap-y-3 border-t border-white/10 pt-6 text-[9px] uppercase tracking-[0.2em] text-ivory/45"><span>Thoughtful design</span><span>Curated collections</span><span>Made for everyday distinction</span></div></div>
        <Reveal delay={0.18} className="hidden lg:block"><div className="relative mx-auto aspect-[4/5] w-full max-w-[420px] border border-gold/25 bg-gradient-to-br from-[#4b4030] via-[#211d18] to-[#090909] p-3"><div className="flex h-full flex-col justify-between border border-gold/20 p-8"><p className="text-[9px] uppercase tracking-[0.35em] text-gold">A quieter kind of statement</p><div className="text-center"><div className="mx-auto mb-8 h-px w-20 bg-gold/70"/><p className="font-display text-8xl leading-none text-[#e5d3b5]">J.</p><p className="mt-5 text-[9px] uppercase tracking-[0.42em] text-ivory/55">The art of considered living</p></div><div className="flex items-end justify-between text-[9px] uppercase tracking-[0.2em] text-ivory/45"><span>Est. JEEVA</span><span>01 / 04</span></div></div></div></Reveal>
      </Container>
    </section>
    <section className="border-b border-onyx/10 bg-white"><Container className="grid grid-cols-2 gap-5 py-7 text-center sm:grid-cols-4 sm:py-8">{[["Curated edits","Considered collections"],["Secure checkout","Protected payments"],["Delivery updates","Track your order"],["Made for India","INR pricing"]].map(([heading,sub])=><div key={heading} className="border-r border-onyx/10 last:border-0"><p className="text-[9px] uppercase tracking-[0.18em]">{heading}</p><p className="mt-1 text-[10px] text-onyx/45">{sub}</p></div>)}</Container></section>
    <section className="bg-ivory py-16 sm:py-24"><Container><div className="mb-10 flex flex-wrap items-end justify-between gap-5"><div><p className="text-[9px] uppercase tracking-[0.32em] text-gold-deep">Explore JEEVA</p><h2 className="mt-3 font-display text-4xl sm:text-5xl">Shop by category</h2></div><Link href="/categories" className="border-b border-gold-deep pb-2 text-[9px] uppercase tracking-[0.2em]">View all categories ↗</Link></div>{data.categories.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{data.categories.map((category,index)=><Link key={category.id} href={`/category/${category.slug}`} className="group relative min-h-[230px] overflow-hidden bg-[#28231c]">{category.bannerUrl||category.imageUrl ? <img src={category.bannerUrl||category.imageUrl||""} alt={category.name} loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-65 transition duration-700 group-hover:scale-105 group-hover:opacity-80"/>:<div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_25%,rgba(212,175,114,.3),transparent_40%),linear-gradient(135deg,#332b20,#090909)]"/>}<div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent"/><div className="absolute bottom-0 left-0 right-0 p-6 text-white"><p className="text-[8px] uppercase tracking-[0.3em] text-gold">Collection 0{index+1}</p><h3 className="mt-2 font-display text-3xl">{category.name}</h3><span className="mt-3 inline-block border-b border-gold/70 pb-1 text-[9px] uppercase tracking-[0.2em] text-white/75">Explore edit ↗</span></div></Link>)}</div>:<p className="border border-onyx/10 bg-white p-7 text-sm text-onyx/60">Categories will appear here once activated in the JEEVA admin panel.</p>}</Container></section>
    <section className="bg-white py-16 sm:py-24"><Container><div className="mb-10 flex flex-wrap items-end justify-between gap-5"><div><p className="text-[9px] uppercase tracking-[0.32em] text-gold-deep">Just arrived</p><h2 className="mt-3 font-display text-4xl sm:text-5xl">The latest edit</h2><p className="mt-3 text-sm text-onyx/50">Fresh pieces selected for the season.</p></div><Link href="/collections/new-arrivals" className="border-b border-gold-deep pb-2 text-[9px] uppercase tracking-[0.2em]">Shop new arrivals ↗</Link></div>{data.error?<p className="border border-onyx/10 bg-ivory p-6 text-sm">{data.error}</p>:<ProductGrid products={data.arrivals} emptyTitle="New arrivals are on their way"/>}</Container></section>
    <section className="bg-[#eee9df] py-16 sm:py-24"><Container><div className="mb-10 flex flex-wrap items-end justify-between gap-5"><div><p className="text-[9px] uppercase tracking-[0.32em] text-gold-deep">Loved at JEEVA</p><h2 className="mt-3 font-display text-4xl sm:text-5xl">Best sellers</h2><p className="mt-3 text-sm text-onyx/55">The pieces customers return to.</p></div><Link href="/collections/best-sellers" className="border-b border-gold-deep pb-2 text-[9px] uppercase tracking-[0.2em]">Shop best sellers ↗</Link></div><ProductGrid products={data.bestSellers} emptyTitle="A best-selling edit is coming soon"/></Container></section>
    {data.featured.length>0&&<section className="bg-white py-16 sm:py-24"><Container><div className="mb-10"><p className="text-[9px] uppercase tracking-[0.32em] text-gold-deep">The JEEVA selection</p><h2 className="mt-3 font-display text-4xl sm:text-5xl">Featured pieces</h2></div><ProductGrid products={data.featured}/></Container></section>}
    <section className="relative isolate overflow-hidden border-t border-[#d8cbb7] bg-[#eae4d9] py-16 text-onyx sm:py-24 lg:py-28">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 top-1/2 h-[420px] w-[420px] -translate-y-1/2 rounded-full border border-[#b99a6b]/20 sm:-left-16 sm:h-[600px] sm:w-[600px]" />
      <Container className="relative grid items-center gap-12 lg:grid-cols-[1.15fr_.85fr] lg:gap-20">
        <div className="max-w-2xl">
          <p className="flex items-center gap-3 text-[9px] font-semibold uppercase tracking-[0.34em] text-[#987746]"><span className="h-px w-9 bg-[#987746]" /> The art of unique living</p>
          <h2 className="mt-7 font-display text-5xl font-normal leading-[1.02] tracking-[-0.035em] sm:text-6xl lg:text-[76px]">Make every choice <span className="text-[#987746] italic">feel like your own.</span></h2>
          <p className="mt-7 max-w-lg text-sm leading-7 text-onyx/60 sm:text-base">Explore thoughtful pieces and discover a more personal expression of style. Find the details that make everyday living distinctly yours.</p>
          <div className="mt-9 flex flex-wrap items-center gap-5">
            <Link href="/categories" className="group inline-flex min-h-14 items-center gap-8 bg-onyx px-7 text-[9px] font-semibold uppercase tracking-[0.22em] text-ivory transition duration-300 hover:bg-[#8f7045]">Discover JEEVA <span aria-hidden="true" className="text-base transition-transform duration-300 group-hover:translate-x-1">↗</span></Link>
            <span className="text-[9px] uppercase tracking-[0.2em] text-onyx/45">Find your kind of unique</span>
          </div>
        </div>
        <div className="relative mx-auto w-full max-w-[430px]">
          <div className="relative aspect-[5/4] overflow-hidden bg-[#171613] p-5 text-ivory shadow-[0_24px_70px_rgba(34,27,18,.16)] sm:p-7">
            <div aria-hidden="true" className="absolute -right-20 -top-28 h-[360px] w-[360px] rounded-full border border-[#c6a36d]/35" />
            <div aria-hidden="true" className="absolute -right-8 -top-16 h-[260px] w-[260px] rounded-full border border-[#c6a36d]/20" />
            <div className="relative flex h-full flex-col justify-between border border-white/10 p-5 sm:p-7">
              <div className="flex items-center justify-between text-[8px] uppercase tracking-[0.28em] text-ivory/50"><span>JEEVA / EDITION 01</span><span className="text-[#d6b47d]">India</span></div>
              <div className="text-center"><p className="font-display text-[104px] leading-[.8] text-[#d6b47d] sm:text-[128px]">J.</p><div className="mx-auto mt-7 h-px w-14 bg-[#c6a36d]/70" /><p className="mt-5 text-[8px] uppercase tracking-[0.34em] text-ivory/65">A world of considered choices</p></div>
              <div className="flex items-end justify-between"><span className="text-[8px] uppercase tracking-[0.24em] text-ivory/40">Style · Living · You</span><span className="font-display text-2xl italic text-[#d6b47d]">Be distinct.</span></div>
            </div>
          </div>
          <p className="mt-4 text-right text-[8px] uppercase tracking-[0.24em] text-onyx/40">Thoughtfully curated. Made to be yours.</p>
        </div>
      </Container>
    </section>
  </main>;
}
