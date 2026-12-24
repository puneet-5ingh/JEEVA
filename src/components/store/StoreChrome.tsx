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
import { GlassHeader } from "@/components/store/GlassHeader";
import { AtelierFooter } from "@/components/store/AtelierFooter";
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
  useEffect(() => {
    if (menuOpen) { setMenuMounted(true); return; }
    const timer = window.setTimeout(() => setMenuMounted(false), 200);
    return () => window.clearTimeout(timer);
  }, [menuOpen]);
  const [storeSettings, setStoreSettings] = useState<StorefrontChromeSettings>(DEFAULT_STOREFRONT);
  const [activeFestivalAnimation, setActiveFestivalAnimation] = useState<PublicFestivalAnimation | null>(null);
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
html,body{margin:0;width:100%;height:100%;overflow:hidden;background:transparent;color:#F0F0F0}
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
      className={mobile ? "border-b border-onyx/10" : "group relative"}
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
        className={mobile ? `flex w-full items-center justify-between py-4 text-left text-xs uppercase tracking-[0.18em] ${pathname.startsWith("/category/" + category.slug) || category.children.some((child) => pathname === "/category/" + child.slug) ? "text-gold-deep" : "text-onyx/80"}` : `jeeva-nav-link flex items-center gap-2 whitespace-nowrap py-4 text-[9px] font-semibold uppercase tracking-[0.14em] transition-colors duration-200 hover:text-gold-deep ${openCategory === category.id || pathname.startsWith("/category/" + category.slug) || category.children.some((child) => pathname === "/category/" + child.slug) ? "text-gold-deep" : "text-onyx/70"}`}>
        {category.name}<span aria-hidden="true" className="text-gold-deep">{openCategory === category.id ? "−" : "+"}</span>
      </button>
      {openCategory === category.id && <div
        className={mobile ? "pb-4 pl-3" : "absolute top-full z-50 rounded-2xl border border-onyx/10 bg-white p-6 shadow-[0_30px_70px_-30px_rgba(10,10,10,.45)]"} style={mobile ? undefined : panelPos ?? { left: "50%", width: "min(900px,90vw)", transform: "translateX(-50%)" }}
      >
        <div className={mobile ? "space-y-1" : "grid grid-cols-[1.1fr_2fr] gap-8"}>
          <div className="border-onyx/10 md:border-r md:pr-6">
            <p className="text-[9px] uppercase tracking-[0.24em] text-gold-deep">Explore the collection</p>
            <h3 className="mt-3 font-serif text-2xl text-onyx">{category.name}</h3>
            <p className="mt-2 max-w-xs text-xs leading-6 text-onyx/55">Discover the latest edits, considered essentials and signature pieces.</p>
            <Link href={`/category/${category.slug}`} onClick={() => { setOpenCategory(null); if (mobile) closeMobile(); }}
              className={`mt-5 inline-flex items-center gap-2 border-b border-gold/60 pb-2 text-[9px] font-semibold uppercase tracking-[0.18em] hover:text-onyx ${pathname === "/category/" + category.slug ? "text-gold-deep" : "text-onyx/55"}`}>Shop all {category.name} <span aria-hidden="true">↗</span></Link>
          </div>
          <div className={mobile ? "mt-3 grid grid-cols-2 gap-x-3" : "grid grid-cols-2 gap-x-8 gap-y-2 sm:grid-cols-3"}>
            {category.children.map((child) => <Link key={child.id} href={`/category/${child.slug}`} onClick={() => { setOpenCategory(null); if (mobile) closeMobile(); }}
              className={`border-b border-onyx/5 px-1 py-3 text-xs transition hover:border-gold/50 hover:text-gold-deep ${pathname === "/category/" + child.slug ? "text-gold-deep" : "text-onyx/70"}`}>{child.name}<span className="ml-2 text-gold-deep/60">↗</span></Link>)}
            {category.children.length === 0 && <p className="col-span-full py-3 text-xs text-onyx/45">New collections coming soon.</p>}
          </div>
        </div>
      </div>}
    </div>
  ));

  return (
    <div className="min-h-screen bg-ivory text-onyx">
      <a href="#store-content" className="skip-link">Skip to content</a>
      {announcement.enabled && announcement.messages.length > 0 && (announcement.showDesktop || announcement.showMobile) && <div className={`jeeva-announcement jeeva-announcement-glass relative isolate overflow-hidden ${!announcement.showDesktop ? "md:hidden" : ""} ${!announcement.showMobile ? "hidden md:block" : ""}`} style={{ backgroundColor: "#000000", color: "#FFFFFF" }} role="region" aria-label="Store announcements">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-8 sm:w-14" style={{ background: "linear-gradient(to right, #000000, transparent)" }} />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-8 sm:w-14" style={{ background: "linear-gradient(to left, #000000, transparent)" }} />
        <div className="flex h-[34px] items-center">
          <span className="relative z-20 hidden shrink-0 border-r border-current/15 px-4 py-2 text-[8px] font-bold uppercase tracking-[0.22em] sm:block sm:px-6">JEEVA <span className="ml-1 opacity-50">|</span> NEWS</span>
          <div ref={announcementViewportRef} className="min-w-0 flex-1 overflow-hidden py-2">
            {announcement.mode === "static" ? <div className="flex flex-wrap items-center justify-center py-1" style={{ gap: announcement.messageGap }}>
              {announcement.messages.map((message, index) => <span key={index} className="flex items-center whitespace-nowrap uppercase" style={{ fontSize: 12, fontWeight: 400, letterSpacing: "0.04em" }} >{message}<span aria-hidden="true" style={{ color: "#8A8A8A", marginLeft: announcement.symbolGap }}>{announcement.symbol}</span></span>)}
            </div> : <div ref={announcementTrackRef} className={`jeeva-announcement-track flex w-max items-center ${announcementPaused ? "is-paused" : ""}`} style={{ animationDuration: "45s", "--announcement-shift": `-${announcementSequenceWidth}px` } as CSSProperties}>
              {Array.from({ length: announcementCopies }, (_, copy) => <div key={copy} className="jeeva-announcement-copy flex shrink-0 items-center" style={{ gap: announcement.messageGap, paddingRight: announcement.messageGap, boxSizing: "border-box" }} aria-hidden={copy === 1}>
                {announcement.messages.map((message, index) => <span key={index} className="flex shrink-0 items-center whitespace-nowrap uppercase" style={{ fontSize: 12, fontWeight: 400, letterSpacing: "0.04em" }}>{message}<span aria-hidden="true" style={{ color: "#8A8A8A", marginLeft: announcement.symbolGap }}>{announcement.symbol}</span></span>)}
              </div>)}
            </div>}
          </div>
          {announcement.mode === "ticker" && <button type="button" aria-label={announcementPaused ? "Resume announcement ticker" : "Pause announcement ticker"} aria-pressed={announcementPaused} onClick={() => setAnnouncementPaused((paused) => !paused)} className="relative z-20 inline-flex min-h-9 shrink-0 items-center justify-center border-l border-current/15 px-3 text-[8px] font-bold uppercase tracking-[0.12em] transition hover:bg-black/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-current sm:px-4"><span aria-hidden="true">{announcementPaused ? "▶" : "Ⅱ"}</span><span className="sr-only">{announcementPaused ? "Resume" : "Pause"}</span></button>}
          <span className="relative z-20 hidden shrink-0 border-l border-current/15 px-4 py-2 text-[8px] font-bold uppercase tracking-[0.18em] sm:block sm:px-6">Est. JEEVA</span>
        </div>
      </div>}
      <GlassHeader
        pathname={pathname}
        links={visibleLinks}
        categories={categories}
        showSale={storeSettings.header.showSale}
        showSearch={storeSettings.header.showSearch}
        showAccount={storeSettings.header.showAccount}
        showBag={storeSettings.header.showBag}
        showTrack={storeSettings.header.showTrack}
        bagCount={bagCount}
        customerSignedIn={customerSignedIn}
        customerName={customerName}
        isSeller={isSeller}
        festivalActive={festivalActive}
      />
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
      <AtelierFooter
        description={storeSettings.footer.brandDescription}
        discoverHeading={storeSettings.footer.discoverHeading}
        customerHeading={storeSettings.footer.customerHeading}
        houseHeading={storeSettings.footer.houseHeading}
        discoverLinks={storeSettings.footer.discoverLinks}
        customerLinks={storeSettings.footer.customerLinks}
        houseLinks={storeSettings.footer.houseLinks}
        bottomNote={storeSettings.footer.bottomNote}
        categories={categories}
        isSeller={isSeller}
        isOwner={isOwner}
      />
      <SupportChatbot />
      <VisitorTracker />
      <CookieConsent />
    </div>
  );
}
