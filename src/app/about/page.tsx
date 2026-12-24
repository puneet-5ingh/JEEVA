import type { Metadata } from "next";
import { defaultShareImages, defaultTwitterImages } from "@/lib/share-image";
import Link from "next/link";
import { Container } from "@/components/ui/Container";
const aboutDescription = "Discover the JEEVA approach to considered style and everyday distinction.";
export const metadata: Metadata = {
  title: "Our story",
  description: aboutDescription,
  openGraph: { type: "website", title: "Our story", description: aboutDescription, url: "/about", images: defaultShareImages },
  twitter: { card: "summary_large_image", title: "Our story", description: aboutDescription, images: defaultTwitterImages },
};
export default function AboutPage() { return <main id="main-content"><section className="bg-onyx py-20 text-center text-ivory sm:py-28"><Container><p className="text-[9px] uppercase tracking-[0.35em] text-gold">The house of JEEVA</p><h1 className="mx-auto mt-5 max-w-4xl font-display text-5xl leading-tight sm:text-7xl">The art of being remembered, not noticed.</h1><p className="mx-auto mt-7 max-w-2xl text-sm leading-7 text-ivory/55">JEEVA is built around a simple idea: personal style should feel considered, confident and entirely your own.</p></Container></section><section className="bg-ivory py-16 sm:py-24"><Container className="grid gap-12 md:grid-cols-2 md:items-center"><div className="border border-gold/30 bg-[#1c1c1c] p-8 text-center text-ivory sm:p-14"><p className="font-display text-8xl text-gold">J.</p><p className="mt-5 text-[9px] uppercase tracking-[0.35em] text-ivory/55">Quiet luxury · Indian point of view</p></div><div><p className="text-[9px] uppercase tracking-[0.3em] text-gold-deep">Our philosophy</p><h2 className="mt-4 font-display text-4xl sm:text-5xl">Less noise. More meaning.</h2><p className="mt-6 text-sm leading-8 text-onyx/65">We bring together distinctive fashion and lifestyle finds with an emphasis on thoughtful details, versatile design and a refined everyday experience.</p><p className="mt-4 text-sm leading-8 text-onyx/65">From discovery to delivery, our goal is to make every interaction with JEEVA feel clear, considered and effortless.</p><Link href="/categories" className="mt-8 inline-flex border-b border-gold-deep pb-2 text-[10px] uppercase tracking-[0.2em]">Explore the collection ↗</Link></div></Container></section></main>; }
