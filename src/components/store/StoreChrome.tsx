"use client";

import Link from "next/link";
import { SupportChatbot } from "@/components/shop/SupportChatbot";
import { VisitorTracker } from "@/components/store/VisitorTracker";
import { CookieConsent } from "@/components/store/CookieConsent";
import { CONSENT_OPEN_EVENT } from "@/lib/cookie-consent";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { brand } from "@/config/brand";
import { Container } from "@/components/ui/Container";
import { Logo } from "@/components/ui/Logo";
import SpinningBag from "@/components/store/SpinningBag";
import { SearchSuggest } from "@/components/store/SearchSuggest";
import { DEFAULT_ANNOUNCEMENT_SETTINGS, parseAnnouncementSettings, type AnnouncementSettings } from "@/lib/store-announcement";
import type { PublicFestivalAnimation } from "@/lib/festival-animation";


type StorefrontChromeSettings = {
 festival: { mode:"AUTO"|"MANUAL"|"OFF"; festival:string; startDate:string; endDate:string; showDesktop:boolean; showMobile:boolean; effectsEnabled:boolean };
 header: { showHome:boolean; showShopAll:boolean; showNewArrivals:boolean; showBestSellers:boolean; showSale:boolean; showSearch:boolean; showAccount:boolean; showTrack:boolean; showBag:boolean; logoAnimation: "FADE" | "NONE" | "SHIMMER" };
 footer: { topline:string; toplineLinkLabel:string; toplineLinkHref:string; brandDescription:string; discoverHeading:string; customerHeading:string; houseHeading:string; bottomNote:string; discoverLinks:{label:string;href:string}[]; customerLinks:{label:string;href:string}[]; houseLinks:{label:string;href:string}[] };
};
const DEFAULT_STOREFRONT:StorefrontChromeSettings = {
 festival:{mode:"OFF",festival:"DIWALI",startDate:"",endDate:"",showDesktop:true,showMobile:true,effectsEnabled:true},
 header:{showHome:true,showShopAll:true,showNewArrivals:true,showBestSellers:true,showSale:true,showSearch:true,showAccount:true,showTrack:true,showBag:true,logoAnimation:"FADE" as const},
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

export function StoreChrome({ children, isOwner = false }: { children: ReactNode; isOwner?: boolean }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  // Close the menu and search panel when the page changes.
  useEffect(() => { setMenuOpen(false); setSearchOpen(false); }, [pathname]);
  const [categories, setCategories] = useState<NavCategory[]>([]);
  const [openCategory, setOpenCategory] = useState<string | null>(null);
  const [saleOpen, setSaleOpen] = useState(false);
  const [panelPos, setPanelPos] = useState<{ left: number; width: number } | null>(null);
  // Menu closes on page scroll, or on a tap anywhere outside the panel and its toggle button.
  useEffect(() => {
    if (!menuOpen) return;
    const close = () => setMenuOpen(false);
    const closeOnOutsideTap = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest?.("[data-mobile-menu-panel],[data-mobile-menu-toggle]")) return;
      setMenuOpen(false);
    };
    window.addEventListener("scroll", close, { passive: true });
    document.addEventListener("pointerdown", closeOnOutsideTap, { passive: true });
    return () => {
      window.removeEventListener("scroll", close);
      document.removeEventListener("pointerdown", closeOnOutsideTap);
    };
  }, [menuOpen]);
  // Keeps the panel mounted while its close animation runs. Without this the panel unmounts in the same
  // render that closes it, then remounts a frame later, which shows up as a blink.
  const [menuMounted, setMenuMounted] = useState(false);
  // The header deepens with a soft shadow once the page scrolls.
  const [headerScrolled, setHeaderScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setHeaderScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (menuOpen) { setMenuMounted(true); return; }
    const timer = window.setTimeout(() => setMenuMounted(false), 200);
    return () => window.clearTimeout(timer);
  }, [menuOpen]);
  const [storeSettings, setStoreSettings] = useState<StorefrontChromeSettings>(DEFAULT_STOREFRONT);
  const [activeFestivalAnimation, setActiveFestivalAnimation] = useState<PublicFestivalAnimation | null>(null);
  const [announcement, setAnnouncement] = useState<AnnouncementSettings>({ ...DEFAULT_ANNOUNCEMENT_SETTINGS, messages: [brand.announcement, "Discover the latest arrivals at JEEVA", "Thoughtfully curated. Made to be yours."] });
  const [tickerPaused, setTickerPaused] = useState(false);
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
  // Luxury announcement: one message at a time, centred, easing in every few seconds (paused on hover or by the button).
  const [announcementIndex, setAnnouncementIndex] = useState(0);
  const [announcementPaused, setAnnouncementPaused] = useState(false);
  const [announcementHover, setAnnouncementHover] = useState(false);
  const announcementCount = announcement.messages.length;
  useEffect(() => {
    if (announcement.mode !== "rotate" || announcementCount < 2 || announcementPaused || announcementHover) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setAnnouncementIndex((i) => (i + 1) % announcementCount), 4800);
    return () => window.clearInterval(timer);
  }, [announcement.mode, announcementCount, announcementPaused, announcementHover]);
  const stepAnnouncement = (by: number) => setAnnouncementIndex((i) => (i + by + announcementCount) % Math.max(1, announcementCount));
  const [customerName, setCustomerName] = useState<string | null>(null);
  const [customerSignedIn, setCustomerSignedIn] = useState(false);
  const [isSeller, setIsSeller] = useState(false);
  const [bagCount, setBagCount] = useState(0);

  // Header bag badge: loaded once, then kept in step by "added to bag" and cart-page events (no polling).
  useEffect(() => {
    fetch("/api/cart/count", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (typeof d?.count === "number") setBagCount(d.count); }).catch(() => undefined);
    const onUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ added?: number; count?: number }>).detail ?? {};
      if (typeof detail.count === "number") setBagCount(detail.count);
      else if (typeof detail.added === "number") setBagCount((n) => n + (detail.added ?? 0));
    };
    window.addEventListener("jeeva:cart-updated", onUpdate);
    return () => window.removeEventListener("jeeva:cart-updated", onUpdate);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/customer/profile", { cache: "no-store", signal: controller.signal })
      .then(async (response) => response.ok ? response.json() : null)
      .then((data) => {
        const name = typeof data?.customer?.name === "string" ? data.customer.name.trim() : "";
        setCustomerSignedIn(Boolean(data?.customer));
        setCustomerName(name || null);
        setIsSeller(data?.isSeller === true);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [pathname]);

  useEffect(() => {
    let active = true;
    fetch("/api/storefront-studio", { cache: "no-store" })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        if (active && data) {
          setActiveFestivalAnimation(data.activeFestivalAnimation ?? null);
          setStoreSettings({
            header: { ...DEFAULT_STOREFRONT.header, ...data.header },
            festival: { ...DEFAULT_STOREFRONT.festival, ...data.festival },
            footer: {
              ...DEFAULT_STOREFRONT.footer,
              ...data.footer,
              discoverLinks: data.footer?.discoverLinks ?? DEFAULT_STOREFRONT.footer.discoverLinks,
              customerLinks: data.footer?.customerLinks ?? DEFAULT_STOREFRONT.footer.customerLinks,
              houseLinks: data.footer?.houseLinks ?? DEFAULT_STOREFRONT.footer.houseLinks
            }
          });
        }
      })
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

  const festivalActive = Boolean(activeFestivalAnimation);

  const festivalDocument = activeFestivalAnimation
    ? `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; font-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'">
<style>
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent;color:#F1ECE2}
*{box-sizing:border-box}
${activeFestivalAnimation.css}
html,body,[data-jeeva-festival-animation],[data-jeeva-festival-animation]>*{background:transparent!important}[data-jeeva-festival-animation]{height:100%}[data-jeeva-festival-animation]>*{height:100%!important;min-height:100%}[data-jeeva-festival-animation] .jc-tree{top:auto!important;bottom:1px!important;transform:none!important}
</style>
</head>
<body>
<div data-jeeva-festival-animation="${activeFestivalAnimation.id}">${activeFestivalAnimation.html}</div>
<script>${activeFestivalAnimation.js}</script>
</body>
</html>`
    : "";

  const visibleLinks = links.filter((item) => item.href === "/" ? storeSettings.header.showHome : item.href === "/categories" ? storeSettings.header.showShopAll : item.href.includes("new-arrivals") ? storeSettings.header.showNewArrivals : storeSettings.header.showBestSellers);

  if (pathname.startsWith("/admin") || pathname.startsWith("/design-system") || pathname.startsWith("/seller") || pathname === "/product-preview") return <>{children}</>;

  const closeMobile = () => setMenuOpen(false);
  // Keep the desktop mega menu inside the viewport: centre it under the item, then clamp to the screen edges.
  const panelPositionFor = (rect: DOMRect) => {
    const vw = window.innerWidth;
    const width = Math.min(900, vw - 32);
    const center = rect.left + rect.width / 2;
    const left = Math.min(Math.max(16, center - width / 2), vw - width - 16);
    return { left: left - rect.left, width };
  };
  const categoryMenu = (mobile = false) => categories.map((category) => (
    <div
      key={category.id}
      className={mobile ? "border-b border-white/10" : "group relative"}
      onMouseEnter={(event) => {
        if (!mobile) {
          setSaleOpen(false);
          setOpenCategory(category.id);
          setPanelPos(panelPositionFor(event.currentTarget.getBoundingClientRect()));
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
          setOpenCategory((current) => (current === category.id ? null : category.id));
        }}
        className={mobile ? `flex w-full items-center justify-between py-4 text-left text-xs uppercase tracking-[0.18em] ${pathname.startsWith("/category/" + category.slug) || category.children.some((child) => pathname === "/category/" + child.slug) ? "text-gold" : "text-ivory/85"}` : `flex items-center gap-2 whitespace-nowrap py-4 text-[9px] font-semibold uppercase tracking-[0.14em] transition-colors duration-200 hover:text-gold ${openCategory === category.id || pathname.startsWith("/category/" + category.slug) || category.children.some((child) => pathname === "/category/" + child.slug) ? "text-gold" : "text-ivory/75"}`}>
        {category.name}<span aria-hidden="true" className="text-gold">{openCategory === category.id ? "−" : "+"}</span>
      </button>
      {openCategory === category.id && <div
        className={mobile ? "pb-4 pl-3" : "absolute top-full z-50 border border-white/10 bg-[#111] p-6 shadow-2xl"} style={mobile ? undefined : panelPos ?? { left: "50%", width: "min(900px,90vw)", transform: "translateX(-50%)" }}
      >
        <div className={mobile ? "space-y-1" : "grid grid-cols-[1.1fr_2fr] gap-8"}>
          <div className="border-white/10 md:border-r md:pr-6">
            <p className="text-[9px] uppercase tracking-[0.24em] text-gold">Explore the collection</p>
            <h3 className="mt-3 font-serif text-2xl text-ivory">{category.name}</h3>
            <p className="mt-2 max-w-xs text-xs leading-6 text-ivory/50">Discover the latest edits, considered essentials and signature pieces.</p>
            <Link href={`/category/${category.slug}`} onClick={() => { setOpenCategory(null); if (mobile) closeMobile(); }}
              className={`mt-5 inline-flex items-center gap-2 border-b border-gold/60 pb-2 text-[9px] font-semibold uppercase tracking-[0.18em] hover:text-white ${pathname === "/category/" + category.slug ? "text-gold" : "text-ivory/55"}`}>Shop all {category.name} <span aria-hidden="true">↗</span></Link>
          </div>
          <div className={mobile ? "mt-3 grid grid-cols-2 gap-x-3" : "grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-3"}>
            {category.children.map((child) => <Link key={child.id} href={`/category/${child.slug}`} onClick={() => { setOpenCategory(null); if (mobile) closeMobile(); }}
              className={`border-b border-white/5 px-1 py-3 text-xs transition hover:border-gold/50 hover:text-gold ${pathname === "/category/" + child.slug ? "text-gold" : "text-ivory/75"}`}>{child.name}<span className="ml-2 text-gold/60">↗</span></Link>)}
            {category.children.length === 0 && <p className="col-span-full py-3 text-xs text-ivory/45">New collections coming soon.</p>}
          </div>
        </div>
      </div>}
    </div>
  ));

  return (
    <div className="min-h-screen bg-ivory text-onyx">
      <a href="#store-content" className="skip-link">Skip to content</a>
      {announcement.mode !== "rotate" && announcement.enabled && announcement.messages.length > 0 && (announcement.showDesktop || announcement.showMobile) && <div className={`jeeva-announcement jeeva-announcement-glass jeeva-announcement-lux relative isolate overflow-hidden ${!announcement.showDesktop ? "md:hidden" : ""} ${!announcement.showMobile ? "hidden md:block" : ""}`} style={{ backgroundColor: "#F4EEE2", color: "#2A2620" }} role="region" aria-label="Store announcements">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 sm:w-14" style={{ background: "linear-gradient(to right, #F4EEE2, transparent)" }} />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 sm:w-14" style={{ background: "linear-gradient(to left, #F4EEE2, transparent)" }} />
        <div className="flex h-[34px] items-center">
          <span className="relative z-20 hidden shrink-0 border-r border-[#B58E4F]/25 px-4 py-2 font-display text-[13px] italic leading-none tracking-[0.02em] text-[#9A7B46] sm:block sm:px-6">JEEVA <span className="mx-1 not-italic text-[#B58E4F]/60">·</span> News</span>
          <div ref={announcementViewportRef} className="min-w-0 flex-1 overflow-hidden py-2">
            {announcement.mode === "static" ? <div className="flex flex-wrap items-center justify-center py-1" style={{ gap: announcement.messageGap }}>
              {announcement.messages.map((message, index) => <span key={index} className="flex items-center whitespace-nowrap uppercase" style={{ fontSize: 10, fontWeight: 500, letterSpacing: "0.2em" }} >{message}<span aria-hidden="true" style={{ color: "#B58E4F", marginLeft: announcement.symbolGap }}>{announcement.symbol}</span></span>)}
            </div> : <div ref={announcementTrackRef} className={`jeeva-announcement-track flex w-max items-center ${tickerPaused ? "is-paused" : ""}`} style={{ animationDuration: "45s", "--announcement-shift": `-${announcementSequenceWidth}px` } as CSSProperties}>
              {Array.from({ length: announcementCopies }, (_, copy) => <div key={copy} className="jeeva-announcement-copy flex shrink-0 items-center" style={{ gap: announcement.messageGap, paddingRight: announcement.messageGap, boxSizing: "border-box" }} aria-hidden={copy === 1}>
                {announcement.messages.map((message, index) => <span key={index} className="flex shrink-0 items-center whitespace-nowrap uppercase" style={{ fontSize: 10, fontWeight: 500, letterSpacing: "0.2em" }}>{message}<span aria-hidden="true" style={{ color: "#B58E4F", marginLeft: announcement.symbolGap }}>{announcement.symbol}</span></span>)}
              </div>)}
            </div>}
          </div>
          {announcement.mode === "ticker" && <button type="button" aria-label={tickerPaused ? "Resume announcement ticker" : "Pause announcement ticker"} aria-pressed={tickerPaused} onClick={() => setTickerPaused((paused) => !paused)} className="relative z-20 inline-flex min-h-9 shrink-0 items-center justify-center border-l border-current/15 px-3 text-[8px] font-bold uppercase tracking-[0.12em] transition hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-current sm:px-4"><span aria-hidden="true">{tickerPaused ? "▶" : "Ⅱ"}</span><span className="sr-only">{tickerPaused ? "Resume" : "Pause"}</span></button>}
          <span className="relative z-20 hidden shrink-0 border-l border-[#B58E4F]/25 px-4 py-2 font-display text-[13px] italic leading-none tracking-[0.02em] text-[#9A7B46] sm:block sm:px-6">Est. JEEVA</span>
        </div>
      </div>}
      {announcement.mode === "rotate" && announcement.enabled && announcement.messages.length > 0 && (announcement.showDesktop || announcement.showMobile) && <div onMouseEnter={() => setAnnouncementHover(true)} onMouseLeave={() => setAnnouncementHover(false)} onFocus={() => setAnnouncementHover(true)} onBlur={() => setAnnouncementHover(false)} className={`jeeva-announce relative isolate overflow-hidden ${!announcement.showDesktop ? "md:hidden" : ""} ${!announcement.showMobile ? "hidden md:block" : ""}`} role="region" aria-roledescription="carousel" aria-label="Store announcements">
        <div className="relative mx-auto flex h-[38px] max-w-[1600px] items-center justify-between gap-2 px-2 sm:px-6">
          <span aria-hidden="true" className="hidden w-40 shrink-0 items-center gap-2 md:flex"><span className="h-1 w-1 rotate-45 bg-[#B58E4F]" /><span className="font-display text-[13px] italic text-[#8A6A35]">The JEEVA edit</span></span>
          <div className="flex min-w-0 flex-1 items-center justify-center gap-1 sm:gap-3">
            {announcementCount > 1 && <button type="button" onClick={() => stepAnnouncement(-1)} aria-label="Previous announcement" className="jeeva-announce-arrow">‹</button>}
            <div className="relative h-[38px] min-w-0 flex-1 overflow-hidden sm:max-w-[640px]" aria-live={announcementPaused || announcementHover ? "polite" : "off"}>
              {announcement.messages.map((message, index) => (
                <p key={index} aria-hidden={index !== announcementIndex % announcementCount} className={`jeeva-announce-line absolute inset-0 flex items-center justify-center gap-3 px-1 text-center ${index === announcementIndex % announcementCount ? "is-on" : ""}`}>
                  <span aria-hidden="true" className="hidden text-[9px] text-[#B58E4F] sm:inline">{announcement.symbol || "✦"}</span>
                  <span className="line-clamp-2 text-[9.5px] font-medium uppercase leading-[1.35] tracking-[0.14em] text-[#2A2620]/85 sm:truncate sm:text-[10.5px] sm:tracking-[0.26em]">{message}</span>
                  <span aria-hidden="true" className="hidden text-[9px] text-[#B58E4F] sm:inline">{announcement.symbol || "✦"}</span>
                </p>
              ))}
            </div>
            {announcementCount > 1 && <button type="button" onClick={() => stepAnnouncement(1)} aria-label="Next announcement" className="jeeva-announce-arrow">›</button>}
          </div>
          <span className="hidden w-40 shrink-0 items-center justify-end gap-3 md:flex">
            {announcementCount > 1 && <span aria-hidden="true" className="flex gap-1.5">{announcement.messages.map((_, index) => <span key={index} className={`h-[3px] rounded-full transition-all duration-500 ${index === announcementIndex % announcementCount ? "w-4 bg-[#B58E4F]" : "w-[3px] bg-[#B58E4F]/35"}`} />)}</span>}
            {announcementCount > 1 && <button type="button" onClick={() => setAnnouncementPaused((paused) => !paused)} aria-pressed={announcementPaused} aria-label={announcementPaused ? "Play announcements" : "Pause announcements"} className="jeeva-announce-arrow text-[9px]">{announcementPaused ? "▶" : "❚❚"}</button>}
          </span>
        </div>
      </div>}
      <header data-festival-active={festivalActive ? "true" : "false"} data-festival={activeFestivalAnimation?.name.toLowerCase() ?? ""} data-scrolled={headerScrolled ? "true" : "false"} className={`jeeva-store-header jeeva-header-lux sticky top-0 z-40 text-ivory ${festivalActive ? "jeeva-festival-header" : ""}`}>
        <Container className="relative z-10 grid min-h-[76px] w-full max-w-none grid-cols-[5.25rem_auto_5.25rem] items-center gap-3 sm:grid-cols-[9rem_auto_9rem] lg:grid-cols-[18rem_auto_18rem] px-4 sm:px-8 lg:px-12">
          <div className="justify-self-start flex items-center gap-2"><button type="button" data-mobile-menu-toggle="" aria-label={menuOpen ? "Close menu" : "Open menu"} aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)} className={`z-10 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xl transition duration-300 sm:h-10 sm:w-10 2xl:hidden ${menuOpen || pathname === "/" || pathname.startsWith("/category") || pathname.startsWith("/categories") || pathname.startsWith("/collections") || pathname.startsWith("/sale") ? "border-gold/70 bg-gold/[0.08] text-gold shadow-[0_0_20px_-8px_rgba(212,175,114,0.6)]" : "border-white/[0.12] text-ivory/80 hover:border-gold/70 hover:bg-gold/[0.06] hover:text-gold hover:shadow-[0_0_20px_-6px_rgba(212,175,114,0.6)]"}`}>{menuOpen ? "×" : "☰"}</button><button type="button" aria-label={searchOpen ? "Close search" : "Open search"} aria-expanded={searchOpen} onClick={() => { setSearchOpen((open) => !open); setTimeout(() => document.getElementById("store-search-header")?.focus(), 60); }} className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition duration-300 sm:h-10 sm:w-10 2xl:hidden ${searchOpen || pathname.startsWith("/search") ? "border-gold/70 bg-gold/[0.08] text-gold shadow-[0_0_20px_-8px_rgba(212,175,114,0.6)]" : "border-white/[0.12] text-ivory/80 hover:border-gold/70 hover:bg-gold/[0.06] hover:text-gold hover:shadow-[0_0_20px_-6px_rgba(212,175,114,0.6)]"}`}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2" strokeLinecap="round"/></svg></button></div>
          <div className="pointer-events-auto justify-self-center"><Logo className="text-2xl text-ivory sm:text-[28px]" animation={storeSettings.header.logoAnimation} /></div>
          <div className="justify-self-end flex shrink-0 items-center justify-end gap-1.5 sm:gap-2.5">
            <Link href={isSeller ? "/seller" : "/sell"} className={`group hidden h-9 items-center rounded-full border px-4 text-[9px] font-medium uppercase tracking-[0.18em] transition duration-300 lg:inline-flex sm:h-10 ${pathname.startsWith("/sell") ? "border-gold/70 bg-gold/[0.08] text-gold shadow-[0_0_20px_-8px_rgba(212,175,114,0.6)]" : "border-white/[0.12] text-ivory/80 hover:border-gold/70 hover:bg-gold/[0.06] hover:text-gold hover:shadow-[0_0_20px_-6px_rgba(212,175,114,0.6)]"}`}>{isSeller ? "Seller panel" : "Sell on JEEVA"}</Link>
            {storeSettings.header.showAccount && <Link href="/account" aria-label={customerSignedIn ? `Account for ${customerName || "customer"}` : "My account"} title={customerSignedIn ? (customerName || "My account") : "My account"} className={`group inline-flex h-9 w-9 items-center justify-center gap-2 rounded-full border transition duration-300 sm:h-10 sm:w-10 lg:w-auto lg:px-3 ${pathname.startsWith("/account") ? "border-gold/70 bg-gold/[0.08] text-gold shadow-[0_0_20px_-8px_rgba(212,175,114,0.6)]" : "border-white/[0.12] text-ivory/80 hover:border-gold/70 hover:bg-gold/[0.06] hover:text-gold hover:shadow-[0_0_20px_-6px_rgba(212,175,114,0.6)]"}`}>
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="12" cy="8" r="3.25"/><path d="M5.5 20a6.5 6.5 0 0 1 13 0"/></svg>
              <span className="hidden max-w-[150px] truncate text-[9px] font-medium uppercase tracking-[0.13em] lg:inline">{customerSignedIn ? (customerName || "My account") : "Account"}</span>
            </Link>}
            {storeSettings.header.showTrack && <Link href="/track" aria-label="Track order" title="Track order" className={`group hidden sm:inline-flex h-9 w-9 items-center justify-center gap-2 rounded-full border transition duration-300 sm:h-10 sm:w-10 lg:w-auto lg:px-3 ${pathname.startsWith("/track") ? "border-gold/70 bg-gold/[0.08] text-gold shadow-[0_0_20px_-8px_rgba(212,175,114,0.6)]" : "border-white/[0.12] text-ivory/80 hover:border-gold/70 hover:bg-gold/[0.06] hover:text-gold hover:shadow-[0_0_20px_-6px_rgba(212,175,114,0.6)]"}`}>
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h11v10H3zM14 10h4l3 3v4h-7z"/><circle cx="7.5" cy="18" r="1.5"/><circle cx="18" cy="18" r="1.5"/></svg>
              <span className="hidden text-[9px] font-medium uppercase tracking-[0.16em] lg:inline">Track</span>
            </Link>}
            {storeSettings.header.showBag && <Link href="/cart" data-cart-icon="" aria-label={bagCount > 0 ? `Shopping bag, ${bagCount} item${bagCount === 1 ? "" : "s"}` : "Shopping bag"} title="Shopping bag" className={`group relative inline-flex h-9 w-9 items-center justify-center rounded-full border transition duration-300 sm:h-10 sm:w-10 ${pathname.startsWith("/cart") || pathname.startsWith("/checkout") ? "border-gold/70 bg-gold/[0.08] text-gold shadow-[0_0_20px_-8px_rgba(212,175,114,0.6)]" : "border-white/[0.12] text-ivory/80 hover:border-gold/70 hover:bg-gold/[0.06] hover:text-gold hover:shadow-[0_0_20px_-6px_rgba(212,175,114,0.6)]"}`}>
              <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 8h14l-1 13H6L5 8Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/></svg>
              <span className="sr-only">Shopping bag</span>
              {bagCount > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-gold px-1 text-[9px] font-bold tabular-nums text-onyx shadow">{bagCount > 99 ? "99+" : bagCount}</span>}
            </Link>}
          </div>
        </Container>
        {searchOpen && <div className="jeeva-search-drop jeeva-liquid-panel absolute inset-x-2 top-[calc(100%+8px)] z-50 !overflow-visible rounded-[24px] p-2 sm:inset-x-auto sm:left-4 sm:w-[440px] 2xl:hidden"><SearchSuggest inputId="store-search-header" placeholder="Search products" variant="mobile" /></div>}
        <nav aria-label="Main navigation" className="jeeva-main-nav relative z-10 hidden border-t border-[#D4AF72]/10 2xl:block">
          <Container className="relative flex w-full max-w-none flex-nowrap items-center [justify-content:safe_center] gap-5 overflow-visible whitespace-nowrap px-5 py-0 sm:px-8 lg:px-12">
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
                }} className={`flex items-center gap-2 whitespace-nowrap py-4 text-[9px] font-semibold uppercase tracking-[0.14em] transition-colors duration-200 hover:text-gold ${saleOpen || pathname.startsWith("/sale") ? "text-gold" : "text-ivory/75"}`}>Sale <span aria-hidden="true">⌄</span></button>
              {saleOpen && <div className="absolute left-1/2 top-full z-50 w-56 -translate-x-1/2 border border-white/10 bg-[#111] p-2 shadow-2xl">
                {saleLinks.map((item) => <Link key={item.href} href={item.href} onClick={() => setSaleOpen(false)} className="block px-3 py-2.5 text-xs text-ivory/80 transition hover:bg-white/5 hover:text-gold">{item.label}</Link>)}
              </div>}
            </div>}
            {storeSettings.header.showSearch && <SearchSuggest inputId="store-search-desktop" placeholder="Search collection" variant="desktop" />}
          </Container>
        </nav>
        {(menuOpen || menuMounted) && <div data-mobile-menu-panel="" className={`jeeva-mobile-menu jeeva-liquid-panel jeeva-menu-glass absolute left-2 top-[calc(100%+8px)] z-50 w-[76vw] max-w-[300px] max-h-[72vh] overflow-y-auto overscroll-contain rounded-[24px] px-5 py-3 text-[#090909] sm:left-4 2xl:hidden ${menuOpen ? "" : "is-leaving"}`}><p aria-hidden="true" className="flex items-center gap-2 pb-1 pt-2 text-[9px] uppercase tracking-[0.32em] text-[#9A7B46]"><span className="h-1 w-1 rotate-45 bg-[#B58E4F]" />Explore JEEVA</p><nav aria-label="Mobile navigation" className="mx-auto flex max-w-7xl flex-col">
          
          {visibleLinks.map((item) => <Link key={item.href} href={item.href} onClick={closeMobile} className={`border-b border-white/10 py-4 text-xs uppercase tracking-[0.2em] hover:text-gold ${(item.href === "/" ? pathname === "/" : pathname.startsWith(item.href)) ? "text-gold" : "text-ivory/85"}`}>{item.label}</Link>)}
          {categoryMenu(true)}
          {storeSettings.header.showSale && <div className="border-b border-white/10 py-4"><button type="button" onClick={() => setSaleOpen((open) => !open)} aria-expanded={saleOpen} className={`flex w-full justify-between text-xs font-semibold uppercase tracking-[0.2em] ${saleOpen || pathname.startsWith("/sale") ? "text-gold" : "text-ivory/85"}`}>Sale <span>{saleOpen ? "−" : "+"}</span></button>{saleOpen && <div className="mt-3 pl-3">{saleLinks.map((item) => <Link key={item.href} href={item.href} onClick={() => { closeMobile(); setSaleOpen(false); }} className="block py-2 text-xs text-ivory/75 hover:text-gold">{item.label}</Link>)}</div>}</div>}
          <Link href={isSeller ? "/seller" : "/sell"} onClick={closeMobile} className={`border-b border-white/10 py-4 text-xs uppercase tracking-[0.2em] lg:hidden ${pathname.startsWith("/sell") ? "text-gold" : "text-ivory/85 hover:text-gold"}`}>{isSeller ? "Seller panel" : "Sell on JEEVA"}</Link>
          
          {storeSettings.header.showTrack && <Link href="/track" onClick={closeMobile} className={`border-b border-white/10 py-4 text-xs uppercase tracking-[0.2em] hover:text-gold sm:hidden ${pathname.startsWith("/track") ? "text-gold" : "text-ivory/85"}`}>Track your order</Link>}
        </nav></div>}
      </header>
      <div id="store-content" className="relative">
        {/* Festival animation flies across the top of the home hero (no band in the header). */}
        {pathname === "/" && activeFestivalAnimation && (
          <div
            aria-hidden="true"
            data-desktop={activeFestivalAnimation.showDesktop ? "on" : "off"}
            data-mobile={activeFestivalAnimation.showMobile ? "on" : "off"}
            className={`jeeva-festival-hero pointer-events-none absolute inset-x-0 z-[5] overflow-hidden ${!activeFestivalAnimation.showDesktop ? "md:hidden" : ""} ${!activeFestivalAnimation.showMobile ? "hidden md:block" : ""}`}
          >
            <iframe
              title={`${activeFestivalAnimation.name} festival animation`}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              tabIndex={-1}
              aria-hidden="true"
              srcDoc={festivalDocument}
              className="jeeva-festival-hero__scene border-0"
            />
          </div>
        )}
        {children}
      </div>
      <style jsx>{`
        .jeeva-mobile-menu { animation: jeeva-menu-drop .32s cubic-bezier(.22,.61,.36,1) both; will-change: clip-path; }
        .jeeva-mobile-menu.is-leaving { animation: jeeva-menu-raise .2s cubic-bezier(.4,0,1,1) both; pointer-events: none; }
        @keyframes jeeva-menu-drop { from { clip-path: inset(0 0 100% 0); } to { clip-path: inset(0 0 0 0); } }
        @keyframes jeeva-menu-raise { from { clip-path: inset(0 0 0 0); } to { clip-path: inset(0 0 100% 0); } }
        @media (prefers-reduced-motion: reduce) { .jeeva-mobile-menu, .jeeva-mobile-menu.is-leaving { animation: none; } }
        .jeeva-announcement-track { animation: jeeva-marquee 36s linear infinite; will-change: transform; }
        .jeeva-announcement-track:hover, .jeeva-announcement-track:focus-within, .jeeva-announcement-track.is-paused { animation-play-state: paused; }
        @keyframes jeeva-marquee { from { transform: translate3d(0, 0, 0); } to { transform: translate3d(var(--announcement-shift, -1000px), 0, 0); } }
        @media (prefers-reduced-motion: reduce) { .jeeva-announcement-track { animation: none !important; transform: none; } }
      `}</style>
      <footer className="relative overflow-hidden bg-onyx text-ivory">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/70 to-transparent" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-40 top-24 h-[420px] w-[420px] rounded-full bg-gold/[0.06] blur-3xl" />

        {/* Top line */}
        <div className="border-b border-white/[0.08] bg-[#0D0C0A]">
          <Container className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[9px] uppercase tracking-[0.28em] text-ivory/55"><span className="text-gold">JEEVA</span><span className="mx-3 text-gold/50">✦</span>{storeSettings.footer.topline}</p>
            <Link href={storeSettings.footer.toplineLinkHref} className="group w-fit text-[9px] font-semibold uppercase tracking-[0.24em] text-gold transition hover:text-ivory">{storeSettings.footer.toplineLinkLabel} <span aria-hidden="true" className="inline-block transition group-hover:translate-x-1">↗</span></Link>
          </Container>
        </div>

        {/* Main: brand · links · the bag */}
        <Container className="relative grid gap-12 py-14 md:grid-cols-12 md:gap-10 md:py-16">
          <div className="md:col-span-7 lg:col-span-4">
            <div className="whitespace-nowrap"><Logo className="text-[34px]" animation={storeSettings.header.logoAnimation} /></div>
            <p className="mt-5 max-w-sm text-sm leading-7 text-ivory/60">{storeSettings.footer.brandDescription}</p>
            <p className="mt-5 border-l border-gold/70 pl-3 text-[9px] uppercase leading-5 tracking-[0.26em] text-gold">Considered style.<br />Lasting impression.</p>
            <div className="group/contact relative mt-8 max-w-sm overflow-hidden border border-gold/25 bg-gradient-to-br from-white/[0.05] via-white/[0.015] to-transparent p-5 transition duration-700 hover:border-gold/60">
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-gold/80 to-transparent" />
              <p className="text-[9px] uppercase tracking-[0.3em] text-gold">Concierge</p>
              <ul className="mt-4 space-y-3 text-sm">
                <li>
                  <a href="tel:+911324061426" className="group/item flex items-center gap-3 text-ivory/75 transition hover:text-gold">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-gold/40 text-gold transition group-hover/item:bg-gold group-hover/item:text-onyx" aria-hidden="true">
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" strokeLinejoin="round" /></svg>
                    </span>
                    <span className="tracking-wide">+91 1324061426</span>
                  </a>
                </li>
                <li>
                  <a href="mailto:the.jeeva.store@gmail.com" className="group/item flex items-center gap-3 text-ivory/75 transition hover:text-gold">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center border border-gold/40 text-gold transition group-hover/item:bg-gold group-hover/item:text-onyx" aria-hidden="true">
                      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="5" width="18" height="14" rx="1.5" /><path d="m3.5 6.5 8.5 6 8.5-6" strokeLinejoin="round" /></svg>
                    </span>
                    <span className="break-all tracking-wide">the.jeeva.store@gmail.com</span>
                  </a>
                </li>
              </ul>
              <Link href="/contact" className="mt-5 inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.24em] text-ivory/60 transition hover:text-gold">All ways to reach us <span aria-hidden="true">→</span></Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3 md:order-3 md:col-span-12 lg:order-2 lg:col-span-5 lg:pt-2">
            {[
              { label: "Discover links", heading: storeSettings.footer.discoverHeading, links: storeSettings.footer.discoverLinks },
              { label: "Customer care links", heading: storeSettings.footer.customerHeading, links: storeSettings.footer.customerLinks },
              { label: "About JEEVA links", heading: storeSettings.footer.houseHeading, links: storeSettings.footer.houseLinks.some((link) => link.href === "/how-it-works") ? storeSettings.footer.houseLinks : [...storeSettings.footer.houseLinks.slice(0, 1), { label: "How JEEVA works", href: "/how-it-works" }, ...storeSettings.footer.houseLinks.slice(1)] },
            ].map((col) => (
              <nav key={col.label} aria-label={col.label} className="min-w-0">
                <h2 className="text-[10px] font-medium uppercase tracking-[0.28em] text-gold">{col.heading}</h2>
                <span aria-hidden="true" className="mt-3 block h-px w-8 bg-gold/50" />
                <ul className="mt-5 space-y-3.5 text-sm text-ivory/60">
                  {col.links.map((item, index) => <li key={index}><Link className="inline-block transition duration-300 hover:translate-x-1 hover:text-gold" href={item.href}>{item.label}</Link></li>)}
                </ul>
              </nav>
            ))}
          </div>

          {/* The JEEVA bag on a soft gold halo */}
          <div className="flex flex-col items-center justify-center md:order-2 md:col-span-5 md:items-end lg:order-3 lg:col-span-3">
            <div className="relative flex h-[230px] w-[230px] items-center justify-center">
              <span aria-hidden="true" className="absolute inset-6 rounded-full bg-[radial-gradient(circle,rgba(212,175,114,0.22)_0%,rgba(212,175,114,0.06)_45%,transparent_70%)]" />
              <span aria-hidden="true" className="absolute inset-10 rounded-full border border-gold/15" />
              <div className="relative"><SpinningBag /></div>
            </div>
            <p className="mt-2 text-[9px] uppercase tracking-[0.3em] text-gold/80">Made to be yours</p>
          </div>
        </Container>

        {/* Bottom bar */}
        <div className="border-t border-white/[0.08] bg-[#0D0C0A]">
          <Container className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 py-5 text-[9px] uppercase tracking-[0.12em] text-ivory/45 md:flex-nowrap md:justify-between md:gap-x-3 md:whitespace-nowrap md:[padding-right:6rem] xl:tracking-[0.16em]">
            <span>© {new Date().getFullYear()} {brand.name}.<span className="md:hidden xl:inline"> All rights reserved.</span><span className="ml-3 hidden text-gold/70 xl:inline">{storeSettings.footer.bottomNote}</span></span>
            <nav aria-label="Policies" className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 md:flex-nowrap md:gap-x-3 xl:gap-x-5">
              <Link href="/policies/privacy-policy" className="transition hover:text-gold">Privacy</Link>
              <Link href="/policies/terms" className="transition hover:text-gold">Terms</Link>
              <Link href="/policies/shipping-policy" className="transition hover:text-gold">Shipping</Link>
              <Link href="/policies/return-refund-policy" className="transition hover:text-gold">Returns &amp; refunds</Link>
              <button type="button" onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))} className="uppercase tracking-[inherit] transition hover:text-gold">Cookie settings</button>
            </nav>
            <div className="flex items-center gap-x-3 xl:gap-x-5">
              <Link href={isSeller ? "/seller" : "/sell"} className="transition hover:text-gold">{isSeller ? "Seller panel" : "Sell on JEEVA"}</Link>
              {isOwner && <Link href="/admin/login" className="w-fit border-l border-white/15 pl-5 text-ivory/45 transition hover:text-gold">Admin Portal <span aria-hidden="true">↗</span></Link>}
              <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="uppercase tracking-[inherit] text-gold transition hover:text-ivory">Back to top <span aria-hidden="true">↑</span></button>
            </div>
          </Container>
        </div>
      </footer>
      <SupportChatbot />
      <VisitorTracker />
      <CookieConsent />
    </div>
  );
}
