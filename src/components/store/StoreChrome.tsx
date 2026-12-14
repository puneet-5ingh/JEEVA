"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { brand } from "@/config/brand";
import { Container } from "@/components/ui/Container";
import { Logo } from "@/components/ui/Logo";
import { DEFAULT_ANNOUNCEMENT_SETTINGS, parseAnnouncementSettings, type AnnouncementSettings } from "@/lib/store-announcement";


type StorefrontChromeSettings = {
 festival: { mode:"AUTO"|"MANUAL"|"OFF"; festival:string; startDate:string; endDate:string; showDesktop:boolean; showMobile:boolean; effectsEnabled:boolean };
 header: { showHome:boolean; showShopAll:boolean; showNewArrivals:boolean; showBestSellers:boolean; showSale:boolean; showSearch:boolean; showAccount:boolean; showTrack:boolean; showBag:boolean };
 footer: { topline:string; toplineLinkLabel:string; toplineLinkHref:string; brandDescription:string; discoverHeading:string; customerHeading:string; houseHeading:string; bottomNote:string; discoverLinks:{label:string;href:string}[]; customerLinks:{label:string;href:string}[]; houseLinks:{label:string;href:string}[] };
};
const DEFAULT_STOREFRONT:StorefrontChromeSettings = {
 festival:{mode:"OFF",festival:"DIWALI",startDate:"",endDate:"",showDesktop:true,showMobile:true,effectsEnabled:true},
 header:{showHome:true,showShopAll:true,showNewArrivals:true,showBestSellers:true,showSale:true,showSearch:true,showAccount:true,showTrack:true,showBag:true},
 footer:{topline:"Thoughtfully curated. Made to be yours.",toplineLinkLabel:"Explore collections",toplineLinkHref:"/categories",brandDescription:brand.description,discoverHeading:"Discover",customerHeading:"Customer care",houseHeading:"The house",bottomNote:"Made for the considered life · India",discoverLinks:[{label:"Shop all categories",href:"/categories"},{label:"New arrivals",href:"/collections/new-arrivals"},{label:"Best sellers",href:"/collections/best-sellers"},{label:"Featured edit",href:"/collections/featured"},{label:"Sale",href:"/sale"}],customerLinks:[{label:"My account",href:"/account"},{label:"Track an order",href:"/track"},{label:"Shopping bag",href:"/cart"},{label:"Contact JEEVA",href:"/contact"},{label:"Secure checkout",href:"/checkout"}],houseLinks:[{label:"Our story",href:"/about"},{label:"Search the store",href:"/search"},{label:"Home",href:"/"}]}
};

type NavCategory = { id: string; name: string; slug: string; children: { id: string; name: string; slug: string }[] };
const links = [
  { href: "/", label: "Home" },
  { href: "/categories", label: "Shop all" },
  { href: "/collections/new-arrivals", label: "New arrivals" },
  { href: "/collections/best-sellers", label: "Best sellers" },
];
const saleLinks = [
  { label: "All sale", href: "/sale" },
  { label: "10% OFF or more", href: "/sale?discount=10" },
  { label: "20% OFF or more", href: "/sale?discount=20" },
  { label: "30% OFF or more", href: "/sale?discount=30" },
  { label: "40% OFF or more", href: "/sale?discount=40" },
  { label: "50% OFF or more", href: "/sale?discount=50" },
];

export function StoreChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [categories, setCategories] = useState<NavCategory[]>([]);
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [saleOpen, setSaleOpen] = useState(false);
  const [storeSettings, setStoreSettings] = useState<StorefrontChromeSettings>(DEFAULT_STOREFRONT);
  const [announcement, setAnnouncement] = useState<AnnouncementSettings>({ ...DEFAULT_ANNOUNCEMENT_SETTINGS, messages: [brand.announcement, "Discover the latest arrivals at JEEVA", "Thoughtfully curated. Made to be yours."] });
  const [announcementPaused, setAnnouncementPaused] = useState(false);
  const announcementViewportRef = useRef<HTMLDivElement>(null);
  const announcementTrackRef = useRef<HTMLDivElement>(null);
  const [announcementDuration, setAnnouncementDuration] = useState(36);
  const [announcementSequenceWidth, setAnnouncementSequenceWidth] = useState(0);
  const [announcementCopies, setAnnouncementCopies] = useState(3);

  useEffect(() => {
    const viewport = announcementViewportRef.current;
    const track = announcementTrackRef.current;
    if (!viewport || !track || announcement.mode !== "ticker") return;

    const measure = () => {
      const sequence = track.firstElementChild as HTMLElement | null;
      if (!sequence) return;

      const sequenceWidth = sequence.getBoundingClientRect().width;
      const viewportWidth = viewport.getBoundingClientRect().width;
      if (sequenceWidth <= 0 || viewportWidth <= 0) return;

      // Keep enough identical sequences ahead of the moving track to cover
      // the viewport even when a short message set is narrower than the screen.
      const copies = Math.max(3, Math.ceil(viewportWidth / sequenceWidth) + 2);
      const duration = sequenceWidth / Math.max(1, announcement.speed);

      setAnnouncementSequenceWidth((current) =>
        Math.abs(current - sequenceWidth) > 0.5 ? sequenceWidth : current
      );
      setAnnouncementCopies((current) => current !== copies ? copies : current);
      setAnnouncementDuration((current) =>
        Math.abs(current - duration) > 0.01 ? duration : current
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    const sequence = track.firstElementChild;
    if (sequence) observer.observe(sequence);

    return () => observer.disconnect();
  }, [announcement.mode, announcement.speed, announcement.messages, announcement.fontSize, announcement.fontWeight, announcement.letterSpacing, announcement.messageGap, announcement.symbolGap, announcement.symbol]);
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [customerSignedIn, setCustomerSignedIn] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/customer/profile", { cache: "no-store", signal: controller.signal })
      .then(async (response) => response.ok ? response.json() : null)
      .then((data) => {
        const name = typeof data?.customer?.name === "string" ? data.customer.name.trim() : "";
        setCustomerSignedIn(Boolean(data?.customer));
        setCustomerName(name || null);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [pathname]);

  useEffect(() => {
    let active = true;
    fetch("/api/storefront-studio", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => { if (active && data) setStoreSettings({ header: { ...DEFAULT_STOREFRONT.header, ...data.header }, festival:{...DEFAULT_STOREFRONT.festival,...data.festival}, footer: { ...DEFAULT_STOREFRONT.footer, ...data.footer, discoverLinks:data.footer.discoverLinks??DEFAULT_STOREFRONT.footer.discoverLinks, customerLinks:data.footer.customerLinks??DEFAULT_STOREFRONT.footer.customerLinks, houseLinks:data.footer.houseLinks??DEFAULT_STOREFRONT.footer.houseLinks } }); })
      .catch(() => undefined);
    fetch("/api/store/announcement", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => { if (active && data && Array.isArray(data.messages)) { setAnnouncement(parseAnnouncementSettings(data)); setAnnouncementPaused(false); } })
      .catch(() => undefined);
    fetch("/api/store/navigation", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : [])
      .then((items: NavCategory[]) => { if (active && Array.isArray(items)) setCategories(items); })
      .catch(() => { if (active) setCategories([]); });
    return () => { active = false; };
  }, []);

  const festivalSettings = storeSettings.festival;
  const indiaDateParts = new Intl.DateTimeFormat("en-US", { timeZone:"Asia/Kolkata", year:"numeric", month:"2-digit", day:"2-digit" }).formatToParts(new Date());
  const indiaDatePart = (type:string) => indiaDateParts.find((part) => part.type === type)?.value ?? "";
  const todayInIndia = `${indiaDatePart("year")}-${indiaDatePart("month")}-${indiaDatePart("day")}`;
  const festivalWindowValid = Boolean(festivalSettings.startDate && festivalSettings.endDate && festivalSettings.startDate <= festivalSettings.endDate);
  const festivalInWindow = festivalWindowValid && todayInIndia >= festivalSettings.startDate && todayInIndia <= festivalSettings.endDate;
  const festivalActive = festivalSettings.mode !== "OFF" && festivalSettings.effectsEnabled && (festivalSettings.mode === "MANUAL" || (festivalSettings.mode === "AUTO" && festivalInWindow));

  const visibleLinks = links.filter((item) => item.href === "/" ? storeSettings.header.showHome : item.href === "/categories" ? storeSettings.header.showShopAll : item.href.includes("new-arrivals") ? storeSettings.header.showNewArrivals : storeSettings.header.showBestSellers);

  if (pathname.startsWith("/admin") || pathname.startsWith("/design-system")) return <>{children}</>;

  const closeMobile = () => setMenuOpen(false);
  const categoryMenu = (mobile = false) => categories.map((category) => (
    <div
      key={category.id}
      className={mobile ? "border-b border-white/10" : "group relative"}
      onMouseEnter={() => {
        if (!mobile) {
          setSaleOpen(false);
          setOpenCategory(category.id);
        }
      }}
      onMouseLeave={() => {
        if (!mobile) {
          setOpenCategory((current) => current === category.id ? null : current);
        }
      }}
    >
      <button type="button" aria-expanded={openCategory === category.id}
        onMouseEnter={() => !mobile && setOpenCategory(category.id)}
        onFocus={() => {
          if (!mobile) {
            setSaleOpen(false);
            setOpenCategory(category.id);
          }
        }}
        onClick={() => {
          setSaleOpen(false);
          setOpenCategory(category.id);
        }}
        className={mobile ? "flex w-full items-center justify-between py-4 text-left text-xs uppercase tracking-[0.18em] text-ivory/85" : "flex items-center gap-2 whitespace-nowrap py-4 text-[9px] font-semibold uppercase tracking-[0.14em] text-ivory/75 transition-colors duration-200 hover:text-gold"}>
        {category.name}<span aria-hidden="true" className="text-gold">{openCategory === category.id ? "−" : "+"}</span>
      </button>
      {openCategory === category.id && <div
        className={mobile ? "pb-4 pl-3" : "absolute left-1/2 top-full z-50 w-[min(900px,90vw)] -translate-x-1/2 border border-white/10 bg-[#111] p-6 shadow-2xl"}
      >
        <div className={mobile ? "space-y-1" : "grid grid-cols-[1.1fr_2fr] gap-8"}>
          <div className="border-white/10 md:border-r md:pr-6">
            <p className="text-[9px] uppercase tracking-[0.24em] text-gold">Explore the collection</p>
            <h3 className="mt-3 font-serif text-2xl text-ivory">{category.name}</h3>
            <p className="mt-2 max-w-xs text-xs leading-6 text-ivory/50">Discover the latest edits, considered essentials and signature pieces.</p>
            <Link href={`/category/${category.slug}`} onClick={() => { setOpenCategory(null); if (mobile) closeMobile(); }}
              className="mt-5 inline-flex items-center gap-2 border-b border-gold/60 pb-2 text-[9px] font-semibold uppercase tracking-[0.18em] text-gold hover:text-white">Shop all {category.name} <span aria-hidden="true">↗</span></Link>
          </div>
          <div className={mobile ? "mt-3 grid grid-cols-2 gap-x-3" : "grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-3"}>
            {category.children.map((child) => <Link key={child.id} href={`/category/${child.slug}`} onClick={() => { setOpenCategory(null); if (mobile) closeMobile(); }}
              className="border-b border-white/5 px-1 py-3 text-xs text-ivory/75 transition hover:border-gold/50 hover:text-gold">{child.name}<span className="ml-2 text-gold/60">↗</span></Link>)}
            {category.children.length === 0 && <p className="col-span-full py-3 text-xs text-ivory/45">New collections coming soon.</p>}
          </div>
        </div>
      </div>}
    </div>
  ));

  return (
    <div className="min-h-screen bg-ivory text-onyx">
      <a href="#store-content" className="skip-link">Skip to content</a>
      {announcement.enabled && announcement.messages.length > 0 && (announcement.showDesktop || announcement.showMobile) && <div className={`jeeva-announcement relative isolate overflow-hidden ${!announcement.showDesktop ? "md:hidden" : ""} ${!announcement.showMobile ? "hidden md:block" : ""}`} style={{ backgroundColor: announcement.backgroundColor, color: announcement.textColor }} role="region" aria-label="Store announcements">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 sm:w-14" style={{ background: `linear-gradient(to right, ${announcement.backgroundColor}, transparent)` }} />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 sm:w-14" style={{ background: `linear-gradient(to left, ${announcement.backgroundColor}, transparent)` }} />
        <div className="flex min-h-9 items-center">
          <span className="relative z-20 hidden shrink-0 border-r border-current/15 px-4 py-2 text-[8px] font-bold uppercase tracking-[0.22em] sm:block sm:px-6">JEEVA <span className="ml-1 opacity-50">|</span> NEWS</span>
          <div ref={announcementViewportRef} className="min-w-0 flex-1 overflow-hidden py-2">
            {announcement.mode === "static" ? <div className="flex flex-wrap items-center justify-center py-1" style={{ gap: announcement.messageGap }}>
              {announcement.messages.map((message, index) => <span key={index} className="flex items-center whitespace-nowrap uppercase" style={{ fontSize: announcement.fontSize, fontWeight: Number(announcement.fontWeight), letterSpacing: announcement.letterSpacing }} >{message}<span aria-hidden="true" style={{ color: announcement.symbolColor, marginLeft: announcement.symbolGap }}>{announcement.symbol}</span></span>)}
            </div> : <div ref={announcementTrackRef} className={`jeeva-announcement-track flex w-max items-center ${announcementPaused ? "is-paused" : ""}`} style={{ animationDuration: `${announcementDuration}s`, "--announcement-shift": `-${announcementSequenceWidth}px` } as CSSProperties}>
              {Array.from({ length: announcementCopies }, (_, copy) => <div key={copy} className="jeeva-announcement-copy flex shrink-0 items-center" style={{ gap: announcement.messageGap, paddingRight: announcement.messageGap, boxSizing: "border-box" }} aria-hidden={copy === 1}>
                {announcement.messages.map((message, index) => <span key={index} className="flex shrink-0 items-center whitespace-nowrap uppercase" style={{ fontSize: announcement.fontSize, fontWeight: Number(announcement.fontWeight), letterSpacing: announcement.letterSpacing }}>{message}<span aria-hidden="true" style={{ color: announcement.symbolColor, marginLeft: announcement.symbolGap }}>{announcement.symbol}</span></span>)}
              </div>)}
            </div>}
          </div>
          {announcement.mode === "ticker" && <button type="button" aria-label={announcementPaused ? "Resume announcement ticker" : "Pause announcement ticker"} aria-pressed={announcementPaused} onClick={() => setAnnouncementPaused((paused) => !paused)} className="relative z-20 inline-flex min-h-9 shrink-0 items-center justify-center border-l border-current/15 px-3 text-[8px] font-bold uppercase tracking-[0.12em] transition hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-current sm:px-4"><span aria-hidden="true">{announcementPaused ? "▶" : "Ⅱ"}</span><span className="sr-only">{announcementPaused ? "Resume" : "Pause"}</span></button>}
          <span className="relative z-20 hidden shrink-0 border-l border-current/15 px-4 py-2 text-[8px] font-bold uppercase tracking-[0.18em] sm:block sm:px-6">Est. JEEVA</span>
        </div>
      </div>}
      <header data-festival-active={festivalActive ? "true" : "false"} data-festival={festivalSettings.festival.toLowerCase()} className={`jeeva-store-header sticky top-0 z-40 border-b border-white/10 bg-onyx text-ivory shadow-[0_8px_30px_rgba(0,0,0,.12)] ${festivalActive ? "jeeva-festival-header" : ""} ${!festivalSettings.showDesktop ? "jeeva-festival-no-desktop" : ""} ${!festivalSettings.showMobile ? "jeeva-festival-no-mobile" : ""}`}>
        {festivalActive && <div aria-hidden="true" className="jeeva-festival-ornament"><span>✦</span><span>✧</span><span>✦</span></div>}
        <Container className="relative flex min-h-[76px] w-full max-w-none items-center justify-between gap-3 px-4 sm:px-8 lg:px-12">
          <button type="button" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className="z-10 inline-flex h-10 w-10 shrink-0 items-center justify-center border border-white/15 text-xl text-gold transition hover:border-gold md:hidden">{menuOpen ? "×" : "☰"}</button>
          <div className="pointer-events-auto absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"><Logo className="text-2xl sm:text-[28px]" /></div>
          <div className="ml-auto flex shrink-0 items-center justify-end gap-1.5 sm:gap-2.5">
            {storeSettings.header.showAccount && <Link href="/account" aria-label={customerSignedIn ? `Account for ${customerName || "customer"}` : "My account"} title={customerSignedIn ? (customerName || "My account") : "My account"} className="group inline-flex h-9 w-9 items-center justify-center gap-2 border border-white/10 text-ivory/75 transition duration-200 hover:border-gold/70 hover:bg-white/[0.04] hover:text-gold sm:h-10 sm:w-10 lg:w-auto lg:px-3">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="12" cy="8" r="3.25"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/></svg>
              <span className="hidden max-w-[150px] truncate text-[9px] font-medium uppercase tracking-[0.13em] lg:inline">{customerSignedIn ? (customerName || "My account") : "Account"}</span>
            </Link>}
            {storeSettings.header.showTrack && <Link href="/track" aria-label="Track order" title="Track order" className="group inline-flex h-9 w-9 items-center justify-center gap-2 border border-white/10 text-ivory/75 transition duration-200 hover:border-gold/70 hover:bg-white/[0.04] hover:text-gold sm:h-10 sm:w-10 lg:w-auto lg:px-3">
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z"/><circle cx="7.5" cy="18" r="1.5"/><circle cx="18" cy="18" r="1.5"/></svg>
              <span className="hidden text-[9px] font-medium uppercase tracking-[0.16em] lg:inline">Track</span>
            </Link>}
            {storeSettings.header.showBag && <Link href="/cart" aria-label="Shopping bag" title="Shopping bag" className="group relative inline-flex h-9 w-9 items-center justify-center border border-gold/50 bg-gold/[0.07] text-gold transition duration-200 hover:border-gold hover:bg-gold/15 sm:h-10 sm:w-10">
              <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 8h14l-1 13H6L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>
              <span className="sr-only">Shopping bag</span>
            </Link>}
          </div>
        </Container>
        <nav aria-label="Main navigation" className="relative hidden border-t border-white/10 md:block">
          <Container className="relative flex w-full max-w-none flex-nowrap items-center gap-6 overflow-visible whitespace-nowrap px-5 py-0 sm:px-8 lg:gap-7 lg:px-12">
            {visibleLinks.map((item) => <Link key={item.href} href={item.href} className={`shrink-0 whitespace-nowrap py-4 text-[9px] font-medium uppercase tracking-[0.14em] transition-colors duration-200 hover:text-gold ${pathname === item.href ? "text-gold" : "text-ivory/75"}`}>{item.label}</Link>)}
            {categoryMenu()}
            {storeSettings.header.showSale && <div
              className="relative shrink-0"
              onMouseEnter={() => {
                setOpenCategory(null);
                setSaleOpen(true);
              }}
              onMouseLeave={() => setSaleOpen(false)}
            >
              <button type="button" aria-expanded={saleOpen} onClick={() => {
                  setOpenCategory(null);
                  setSaleOpen(true);
                }} className="flex items-center gap-2 whitespace-nowrap py-4 text-[9px] font-semibold uppercase tracking-[0.14em] text-ivory/75 transition-colors duration-200 hover:text-gold">Sale <span aria-hidden="true">⌄</span></button>
              {saleOpen && <div className="absolute left-1/2 top-full z-50 w-56 -translate-x-1/2 border border-white/10 bg-[#111] p-2 shadow-2xl">
                {saleLinks.map((item) => <Link key={item.href} href={item.href} onClick={() => setSaleOpen(false)} className="block px-3 py-2.5 text-xs text-ivory/80 transition hover:bg-white/5 hover:text-gold">{item.label}</Link>)}
              </div>}
            </div>}
            {storeSettings.header.showSearch && <form action="/search" method="get" className="ml-auto flex shrink-0 border-b border-white/25 focus-within:border-gold"><label htmlFor="store-search-desktop" className="sr-only">Search products</label><input id="store-search-desktop" name="q" type="search" placeholder="Search collection" className="w-36 bg-transparent px-2 py-2 text-xs text-ivory outline-none placeholder:text-ivory/40 lg:w-44"/><button type="submit" aria-label="Search" className="px-2 text-gold hover:text-white"><svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></button></form>}
          </Container>
        </nav>
        {menuOpen && <div className="border-t border-white/10 bg-onyx px-5 py-5 md:hidden"><nav aria-label="Mobile navigation" className="mx-auto flex max-w-7xl flex-col">
          {visibleLinks.map((item) => <Link key={item.href} href={item.href} onClick={closeMobile} className="border-b border-white/10 py-4 text-xs uppercase tracking-[0.2em] text-ivory/85 hover:text-gold">{item.label}</Link>)}
          {categoryMenu(true)}
          {storeSettings.header.showSale && <div className="border-b border-white/10 py-4"><button type="button" onClick={() => setSaleOpen((open) => !open)} aria-expanded={saleOpen} className="flex w-full justify-between text-xs font-semibold uppercase tracking-[0.2em] text-gold">Sale <span>{saleOpen ? "−" : "+"}</span></button>{saleOpen && <div className="mt-3 pl-3">{saleLinks.map((item) => <Link key={item.href} href={item.href} onClick={() => { closeMobile(); setSaleOpen(false); }} className="block py-2 text-xs text-ivory/75 hover:text-gold">{item.label}</Link>)}</div>}</div>}
          {storeSettings.header.showAccount && <Link href="/account" onClick={closeMobile} className="border-b border-white/10 py-4 text-xs uppercase tracking-[0.2em] text-ivory/85 hover:text-gold">{customerSignedIn ? (customerName || "My account") : "My account / Sign in"}</Link>}
          {storeSettings.header.showTrack && <Link href="/track" onClick={closeMobile} className="border-b border-white/10 py-4 text-xs uppercase tracking-[0.2em] text-ivory/85 hover:text-gold">Track your order</Link>}
          {storeSettings.header.showSearch && <form action="/search" method="get" className="mt-5 flex border-b border-gold/60"><label htmlFor="store-search-mobile" className="sr-only">Search products</label><input id="store-search-mobile" name="q" type="search" placeholder="Search products" className="w-full bg-transparent py-3 text-sm text-white outline-none placeholder:text-white/40"/><button type="submit" className="px-3 text-[9px] uppercase tracking-wider text-gold">Search</button></form>}
        </nav></div>}
      </header>
      <div id="store-content">{children}</div>
      <style jsx>{`
        .jeeva-announcement-track { animation: jeeva-marquee 36s linear infinite; will-change: transform; }
        .jeeva-announcement-track:hover, .jeeva-announcement-track:focus-within, .jeeva-announcement-track.is-paused { animation-play-state: paused; }
        @keyframes jeeva-marquee { from { transform: translate3d(0, 0, 0); } to { transform: translate3d(var(--announcement-shift, -1000px), 0, 0); } }
        @media (prefers-reduced-motion: reduce) { .jeeva-announcement-track { animation: none !important; transform: none; } }
      `}</style>
      <footer className="relative overflow-hidden bg-onyx text-ivory">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent" />
        <div className="border-b border-white/10 bg-[#10100f]">
          <Container className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[9px] uppercase tracking-[0.24em] text-ivory/55"><span className="text-gold">JEEVA</span><span className="mx-3 text-gold/50">✦</span>{storeSettings.footer.topline}</p>
            <Link href={storeSettings.footer.toplineLinkHref} className="w-fit text-[9px] font-semibold uppercase tracking-[0.2em] text-gold transition hover:text-white">{storeSettings.footer.toplineLinkLabel} <span aria-hidden="true">↗</span></Link>
          </Container>
        </div>
        <Container className="grid gap-10 py-12 sm:grid-cols-2 md:grid-cols-[1.5fr_1fr_1fr_1fr] md:gap-8 md:py-14">
          <div className="max-w-sm">
            <Logo className="text-3xl" />
            <p className="mt-5 text-sm leading-7 text-ivory/60">{storeSettings.footer.brandDescription}</p>
            <p className="mt-5 border-l border-gold/70 pl-3 text-[9px] uppercase leading-5 tracking-[0.24em] text-gold">Considered style.<br />Lasting impression.</p>
            <Link href="/contact" className="mt-7 inline-flex items-center gap-2 text-xs text-ivory/70 transition hover:text-gold">Need a hand? Contact JEEVA <span aria-hidden="true">→</span></Link>
          </div>
          <nav aria-label="Discover links">
            <h2 className="text-[10px] font-medium uppercase tracking-[0.24em] text-gold">{storeSettings.footer.discoverHeading}</h2>
            <ul className="mt-5 space-y-3.5 text-sm text-ivory/60">
              {storeSettings.footer.discoverLinks.map((item,index)=><li key={index}><Link className="transition hover:translate-x-1 hover:text-gold" href={item.href}>{item.label}</Link></li>)}
            </ul>
          </nav>
          <nav aria-label="Customer care links">
            <h2 className="text-[10px] font-medium uppercase tracking-[0.24em] text-gold">{storeSettings.footer.customerHeading}</h2>
            <ul className="mt-5 space-y-3.5 text-sm text-ivory/60">
              {storeSettings.footer.customerLinks.map((item,index)=><li key={index}><Link className="transition hover:translate-x-1 hover:text-gold" href={item.href}>{item.label}</Link></li>)}
            </ul>
          </nav>
          <nav aria-label="About JEEVA links">
            <h2 className="text-[10px] font-medium uppercase tracking-[0.24em] text-gold">{storeSettings.footer.houseHeading}</h2>
            <ul className="mt-5 space-y-3.5 text-sm text-ivory/60">
              {storeSettings.footer.houseLinks.map((item,index)=><li key={index}><Link className="transition hover:translate-x-1 hover:text-gold" href={item.href}>{item.label}</Link></li>)}
            </ul>
          </nav>
        </Container>
        <div className="border-t border-white/10">
          <Container className="flex flex-col gap-3 py-5 text-[9px] uppercase tracking-[0.16em] text-ivory/40 sm:flex-row sm:items-center sm:justify-between">
            <span>© {new Date().getFullYear()} {brand.name}. All rights reserved.</span>
            <span className="text-gold/70">{storeSettings.footer.bottomNote}</span>
            <nav aria-label="Policies" className="flex flex-wrap gap-x-4 gap-y-2">
              <Link href="/policies/privacy-policy" className="transition hover:text-gold">Privacy</Link>
              <Link href="/policies/terms" className="transition hover:text-gold">Terms</Link>
              <Link href="/policies/shipping-policy" className="transition hover:text-gold">Shipping</Link>
              <Link href="/policies/return-refund-policy" className="transition hover:text-gold">Returns &amp; refunds</Link>
            </nav>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2"><Link href="/categories" className="w-fit transition hover:text-gold">Back to discovering <span aria-hidden="true">↑</span></Link><Link href="/admin/login" className="w-fit border-l border-white/15 pl-5 text-ivory/45 transition hover:text-gold">Admin Portal <span aria-hidden="true">↗</span></Link></div>
          </Container>
        </div>
      </footer>
    </div>
  );
}
