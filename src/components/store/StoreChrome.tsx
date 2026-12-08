"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { brand } from "@/config/brand";
import { Container } from "@/components/ui/Container";
import { Logo } from "@/components/ui/Logo";

const links = [
  { href: "/categories", label: "Shop all" },
  { href: "/collections/new-arrivals", label: "New arrivals" },
  { href: "/collections/best-sellers", label: "Best sellers" },
  { href: "/about", label: "Our story" },
];

export function StoreChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  // Keep the owner/admin experience independent from the customer storefront.
  if (pathname.startsWith("/admin") || pathname.startsWith("/design-system")) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-screen bg-ivory text-onyx">
      <a href="#store-content" className="skip-link">Skip to content</a>
      <div className="bg-gold px-4 py-2 text-center text-[9px] font-medium uppercase tracking-[0.2em] text-onyx sm:text-[10px]">
        {brand.announcement}
      </div>
      <header className="sticky top-0 z-40 border-b border-white/10 bg-onyx text-ivory shadow-[0_8px_30px_rgba(0,0,0,.12)]">
        <Container className="flex min-h-[72px] items-center justify-between gap-4">
          <button type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className="inline-flex h-10 w-10 items-center justify-center border border-white/15 text-xl text-gold md:hidden">
            {menuOpen ? "×" : "☰"}
          </button>
          <div className="hidden w-28 md:block" />
          <Logo className="text-2xl sm:text-[28px]" />
          <div className="flex min-w-[7rem] items-center justify-end gap-3">
            <Link href="/account" aria-label="My account" title="My account" className="hidden text-[9px] uppercase tracking-[0.18em] text-ivory/70 transition hover:text-gold sm:inline">Account</Link>
            <Link href="/track" aria-label="Track order" title="Track order" className="hidden text-[9px] uppercase tracking-[0.18em] text-ivory/70 transition hover:text-gold sm:inline">Track</Link>
            <Link href="/cart" aria-label="Shopping bag" title="Shopping bag" className="inline-flex h-10 min-w-10 items-center justify-center border border-white/15 px-3 text-gold transition hover:border-gold">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 8h14l-1 13H6L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>
            </Link>
          </div>
        </Container>
        <nav aria-label="Main navigation" className="hidden border-t border-white/10 md:block">
          <Container className="flex items-center justify-center gap-8 py-3">
            {links.map((item) => <Link key={item.href} href={item.href} className={`text-[9px] uppercase tracking-[0.2em] transition hover:text-gold ${pathname === item.href ? "text-gold" : "text-ivory/75"}`}>{item.label}</Link>)}
            <form action="/search" method="get" className="ml-4 flex border-b border-white/25 focus-within:border-gold">
              <label htmlFor="store-search-desktop" className="sr-only">Search products</label>
              <input id="store-search-desktop" name="q" type="search" placeholder="Search collection" className="w-36 bg-transparent px-1 py-1.5 text-xs text-ivory outline-none placeholder:text-ivory/40" />
              <button type="submit" aria-label="Search" className="px-2 text-gold hover:text-white"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></button>
            </form>
          </Container>
        </nav>
        {menuOpen && <div className="border-t border-white/10 bg-onyx px-5 py-5 md:hidden"><nav aria-label="Mobile navigation" className="mx-auto flex max-w-7xl flex-col">
          {links.map((item) => <Link key={item.href} href={item.href} onClick={() => setMenuOpen(false)} className="border-b border-white/10 py-4 text-xs uppercase tracking-[0.2em] text-ivory/85 hover:text-gold">{item.label}</Link>)}
          <Link href="/account" onClick={() => setMenuOpen(false)} className="border-b border-white/10 py-4 text-xs uppercase tracking-[0.2em] text-ivory/85 hover:text-gold">My account / Sign in</Link>
          <Link href="/track" onClick={() => setMenuOpen(false)} className="border-b border-white/10 py-4 text-xs uppercase tracking-[0.2em] text-ivory/85 hover:text-gold">Track your order</Link>
          <form action="/search" method="get" className="mt-5 flex border-b border-gold/60"><label htmlFor="store-search-mobile" className="sr-only">Search products</label><input id="store-search-mobile" name="q" type="search" placeholder="Search products" className="w-full bg-transparent py-3 text-sm text-white outline-none placeholder:text-white/40"/><button type="submit" className="px-3 text-[9px] uppercase tracking-wider text-gold">Search</button></form>
        </nav></div>}
      </header>

      <div id="store-content">{children}</div>

      <footer className="bg-onyx text-ivory">
        <div className="border-b border-white/10"><Container className="grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:py-16">
          <div><Logo className="text-3xl"/><p className="mt-5 max-w-sm text-sm leading-7 text-ivory/55">{brand.description}</p><p className="mt-5 text-[9px] uppercase tracking-[0.25em] text-gold">Considered style. Lasting impression.</p></div>
          <div><h2 className="text-[10px] uppercase tracking-[0.24em] text-gold">Discover</h2><ul className="mt-5 space-y-3 text-sm text-ivory/65"><li><Link className="hover:text-gold" href="/categories">Shop all categories</Link></li><li><Link className="hover:text-gold" href="/collections/new-arrivals">New arrivals</Link></li><li><Link className="hover:text-gold" href="/collections/best-sellers">Best sellers</Link></li><li><Link className="hover:text-gold" href="/collections/featured">Featured edit</Link></li></ul></div>
          <div><h2 className="text-[10px] uppercase tracking-[0.24em] text-gold">Customer care</h2><ul className="mt-5 space-y-3 text-sm text-ivory/65"><li><Link className="hover:text-gold" href="/account">My account</Link></li><li><Link className="hover:text-gold" href="/track">Track an order</Link></li><li><Link className="hover:text-gold" href="/cart">Shopping bag</Link></li><li><Link className="hover:text-gold" href="/contact">Contact JEEVA</Link></li><li><Link className="hover:text-gold" href="/checkout">Secure checkout</Link></li></ul></div>
          <div><h2 className="text-[10px] uppercase tracking-[0.24em] text-gold">The house</h2><ul className="mt-5 space-y-3 text-sm text-ivory/65"><li><Link className="hover:text-gold" href="/about">Our story</Link></li><li><Link className="hover:text-gold" href="/search">Search the store</Link></li><li><Link className="hover:text-gold" href="/">Home</Link></li></ul></div>
        </Container></div>
        <Container className="flex flex-col gap-3 py-6 text-[9px] uppercase tracking-[0.18em] text-ivory/40 sm:flex-row sm:items-center sm:justify-between"><span>© {new Date().getFullYear()} {brand.name}. All rights reserved.</span><span>Made for the considered life · India</span></Container>
      </footer>
    </div>
  );
}
