"use client";

import Link from "next/link";
import JeevaMark from "@/components/store/JeevaMark";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SearchSuggest } from "@/components/store/SearchSuggest";

type NavLink = { href: string; label: string };
type NavCategory = { id: string; name: string; slug: string; children: { id: string; name: string; slug: string }[] };

/**
 * Monochrome glass header: two frosted capsules (menu + wordmark on the left; search, account and bag
 * on the right). The menu opens as a glass box under the header on a computer (drops 10px in 0.25 s,
 * page dims) and as a full-screen sheet on a phone (fades in 0.2 s, large 23px links, search first,
 * categories open with a "+" that turns into "×"). Closes with ✕, Close, Escape or a click outside.
 */
export function GlassHeader(props: {
  pathname: string;
  links: NavLink[];
  categories: NavCategory[];
  showSale: boolean;
  showSearch: boolean;
  showAccount: boolean;
  showBag: boolean;
  showTrack: boolean;
  bagCount: number;
  customerSignedIn: boolean;
  customerName: string | null;
  isSeller: boolean;
  decoration?: ReactNode;
  festivalActive?: boolean;
}) {
  const { pathname, links, categories, bagCount } = props;
  const [open, setOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  // Tap anywhere outside the header closes the search box (the menu has its own scrim).
  useEffect(() => {
    if (!searchOpen) return;
    const onDown = (event: PointerEvent) => { if (headerRef.current && !headerRef.current.contains(event.target as Node)) setSearchOpen(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [searchOpen]);

  useEffect(() => { setOpen(false); setSearchOpen(false); setExpanded(null); }, [pathname]);

  useEffect(() => {
    if (!open && !searchOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); setSearchOpen(false); toggleRef.current?.focus(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, searchOpen]);

  // A full-screen phone menu should not let the page scroll underneath.
  useEffect(() => {
    if (!open || window.matchMedia("(min-width: 1024px)").matches) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, [open]);

  const close = () => setOpen(false);
  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const accountLabel = props.customerSignedIn ? (props.customerName || "My account") : "Account";
  const badge = bagCount > 99 ? "99+" : String(bagCount);

  const icon = {
    search: <svg viewBox="0 0 16 16" className="h-[13px] w-[13px]" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="7" cy="7" r="4.6" /><path d="m10.4 10.4 3.4 3.4" strokeLinecap="round" /></svg>,
    account: <svg viewBox="0 0 16 16" className="h-[13px] w-[13px]" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><circle cx="8" cy="5.4" r="2.6" /><path d="M3 14a5 5 0 0 1 10 0" strokeLinecap="round" /></svg>,
    bag: <svg viewBox="0 0 16 16" className="h-[13px] w-[13px]" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" aria-hidden="true"><path d="M3 5.5h10l-.8 8.5H3.8L3 5.5Z" /><path d="M5.8 5.5V4.4a2.2 2.2 0 0 1 4.4 0v1.1" strokeLinecap="round" /></svg>,
  };

  const iconButton = "grid h-6 w-6 place-items-center rounded-full text-[#0A0A0A] transition-colors duration-200 hover:bg-black/[0.06] sm:h-[26px] sm:w-[26px]";

  return (
    <header ref={headerRef} className={`jeeva-glass-header sticky top-0 ${open ? "z-[70]" : "z-40"} px-2 pt-2 sm:px-4 sm:pt-3 ${props.festivalActive ? "min-h-[104px] pb-2 sm:pb-3" : pathname === "/" ? "-mb-9 sm:-mb-[42px]" : "pb-2 sm:pb-3"}`} data-festival-active={props.festivalActive ? "true" : "false"}>
      {props.decoration}
      {/* Liquid-glass lens: bends what is behind the glass near its edges (Chromium); other browsers use the frosted fallback. */}
      <svg aria-hidden="true" width="0" height="0" className="absolute" focusable="false">
        <filter id="jeeva-liquid-lens" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.018" numOctaves="2" seed="7" result="noise" />
          <feGaussianBlur in="noise" stdDeviation="2.2" result="soft" />
          <feDisplacementMap in="SourceGraphic" in2="soft" scale="22" xChannelSelector="R" yChannelSelector="G" result="bent" />
          <feGaussianBlur in="bent" stdDeviation="0.6" />
        </filter>
      </svg>
      <div className="relative z-10 flex items-center justify-between gap-2">
        {/* Left capsule: menu + wordmark */}
        <div className="jeeva-liquid flex h-7 items-center gap-1.5 rounded-full pl-0.5 pr-3 sm:h-[30px] sm:gap-2 sm:pr-4">
          <button
            ref={toggleRef}
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="jeeva-glass-menu"
            onClick={() => { setSearchOpen(false); setOpen((value) => !value); }}
            className={`relative grid h-6 w-6 place-items-center rounded-full transition-colors duration-200 sm:h-[26px] sm:w-[26px] ${open ? "bg-[#E6E6E6]" : "bg-white/75 hover:bg-white"}`}
          >
            <span aria-hidden="true" className={`absolute h-[1.5px] w-[13px] rounded-full bg-[#0A0A0A] transition-transform duration-[250ms] ease-out ${open ? "rotate-45" : "-translate-y-[3px]"}`} />
            <span aria-hidden="true" className={`absolute h-[1.5px] w-[13px] rounded-full bg-[#0A0A0A] transition-transform duration-[250ms] ease-out ${open ? "-rotate-45" : "translate-y-[3px]"}`} />
          </button>
          <Link href="/" aria-label="JEEVA home" className="jeeva-wordmark group/logo inline-flex items-center gap-1.5 text-[15px] leading-none text-[#0A0A0A]"><JeevaMark className="h-[13px] w-[26px] transition-transform duration-500 group-hover/logo:rotate-180" />JEEVA</Link>
        </div>

        {/* Right capsule: search, account, bag */}
        <div className="jeeva-liquid flex h-7 items-center gap-0.5 rounded-full px-1 sm:h-[30px] sm:gap-1">
          {props.showSearch && (
            <button type="button" aria-label="Search" aria-expanded={searchOpen} onClick={() => { setOpen(false); setSearchOpen((value) => !value); }} className={`${iconButton} ${searchOpen ? "bg-black/[0.06]" : ""}`}>{icon.search}</button>
          )}
          {props.showAccount && (
            <Link href="/account" aria-label={props.customerSignedIn ? `Account for ${accountLabel}` : "My account"} title={accountLabel} className={`${iconButton} hidden sm:grid`}>{icon.account}</Link>
          )}
          {props.showBag && (
            <Link href="/cart" data-cart-icon="" aria-label={bagCount > 0 ? `Shopping bag, ${bagCount} item${bagCount === 1 ? "" : "s"}` : "Shopping bag"} className={`${iconButton} relative`}>
              {icon.bag}
              {bagCount > 0 && <span aria-hidden="true" className="absolute -right-1 -top-1 grid h-[15px] min-w-[15px] place-items-center rounded-full bg-[#0A0A0A] px-[3px] text-[9px] font-semibold tabular-nums leading-none text-white">{badge}</span>}
            </Link>
          )}
        </div>
      </div>

      {/* Search panel */}
      {searchOpen && (
        <div className="jeeva-liquid-panel jeeva-menu-drop relative z-10 ml-auto mt-2 w-full max-w-[460px] rounded-[20px] p-3">
          <SearchSuggest inputId="store-search-glass" placeholder="Search JEEVA" variant="mobile" />
        </div>
      )}

      {/* Dimmed page behind the open menu (click to close) */}
      {open && <button type="button" aria-label="Close menu" tabIndex={-1} onClick={close} className="jeeva-menu-scrim fixed inset-0 z-[45] cursor-default bg-black/25 lg:z-0 lg:bg-black/20" />}

      {open && (
        <div id="jeeva-glass-menu" ref={panelRef} role="dialog" aria-modal="true" aria-label="Menu" className="fixed inset-y-2 left-2 z-50 w-[min(340px,calc(100vw-56px))] lg:absolute lg:inset-auto lg:left-4 lg:top-full lg:mt-2 lg:w-auto">
          {/* Computer: glass box under the header */}
          <div className="jeeva-liquid-panel jeeva-menu-drop hidden w-[min(720px,calc(100vw-32px))] rounded-[24px] p-7 lg:block">
            <nav aria-label="Main" className="flex flex-wrap gap-x-7 gap-y-2">
              {links.map((item) => <Link key={item.href} href={item.href} onClick={close} className={`text-[15px] font-medium transition-colors duration-200 hover:text-[#0A0A0A] ${active(item.href) ? "text-[#0A0A0A] underline underline-offset-4" : "text-[#333333]"}`}>{item.label}</Link>)}
              {props.showSale && <Link href="/sale" onClick={close} className={`text-[15px] font-medium transition-colors duration-200 hover:text-[#0A0A0A] ${active("/sale") ? "text-[#0A0A0A] underline underline-offset-4" : "text-[#333333]"}`}>Sale</Link>}
            </nav>
            {categories.length > 0 && (
              <>
                <p className="mt-7 text-[11px] uppercase tracking-[0.2em] text-[#8A8A8A]">Categories</p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {categories.map((category) => (
                    <Link key={category.id} href={`/category/${category.slug}`} onClick={close} className={`jeeva-liquid-pill rounded-full px-4 py-2.5 text-center text-[13px] transition-colors duration-200 hover:bg-[#0A0A0A] hover:text-white ${active(`/category/${category.slug}`) ? "bg-[#0A0A0A] text-white" : "text-[#0A0A0A]"}`}>{category.name}</Link>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Phone and tablet: full-screen sheet */}
          <div className="jeeva-drawer-slide jeeva-liquid-sheet flex h-full flex-col overflow-y-auto overscroll-contain rounded-[24px] px-5 pb-6 pt-4 lg:hidden">
            <div className="flex items-center justify-between">
              <span className="jeeva-wordmark group/logo inline-flex items-center gap-1.5 text-[15px] text-[#0A0A0A]"><JeevaMark className="h-[13px] w-[26px] transition-transform duration-500 group-hover/logo:rotate-180" />JEEVA</span>
              <button type="button" onClick={close} aria-label="Close menu" className="grid h-8 w-8 place-items-center rounded-full bg-white/80 text-[#0A0A0A]">
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
              </button>
            </div>
            {props.showSearch && <div className="mt-5"><SearchSuggest inputId="store-search-menu" placeholder="Search JEEVA" variant="mobile" /></div>}
            <nav aria-label="Mobile" className="mt-6 flex flex-col">
              {links.map((item) => <Link key={item.href} href={item.href} onClick={close} className={`py-2 text-[23px] leading-tight ${active(item.href) ? "font-semibold text-[#0A0A0A]" : "text-[#0A0A0A]"}`}>{item.label}</Link>)}
              {props.showSale && <Link href="/sale" onClick={close} className="py-2 text-[23px] leading-tight text-[#0A0A0A]">Sale</Link>}
            </nav>
            {categories.length > 0 && (
              <div className="mt-5 border-t border-[#D9D9D9]">
                {categories.map((category) => {
                  const isOpen = expanded === category.id;
                  return (
                    <div key={category.id} className="border-b border-[#D9D9D9]">
                      <div className="flex items-center justify-between">
                        <Link href={`/category/${category.slug}`} onClick={close} className="flex-1 py-3.5 text-[16px] text-[#0A0A0A]">{category.name}</Link>
                        {category.children.length > 0 && (
                          <button type="button" aria-expanded={isOpen} aria-label={`${isOpen ? "Hide" : "Show"} ${category.name} sections`} onClick={() => setExpanded(isOpen ? null : category.id)} className="grid h-9 w-9 place-items-center text-[#0A0A0A]">
                            <span aria-hidden="true" className={`text-[20px] leading-none transition-transform duration-200 ${isOpen ? "rotate-45" : ""}`}>+</span>
                          </button>
                        )}
                      </div>
                      {isOpen && (
                        <div className="jeeva-menu-fade grid grid-cols-2 gap-x-4 pb-3">
                          {category.children.map((child) => <Link key={child.id} href={`/category/${child.slug}`} onClick={close} className="py-2 text-[14px] text-[#5C5C5C] hover:text-[#0A0A0A]">{child.name}</Link>)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <div className="mt-auto pt-8">
              <div className="flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-[#5C5C5C]">
                {props.showAccount && <Link href="/account" onClick={close} className="hover:text-[#0A0A0A]">{accountLabel}</Link>}
                <Link href="/about" onClick={close} className="hover:text-[#0A0A0A]">Our story</Link>
                <Link href="/contact" onClick={close} className="hover:text-[#0A0A0A]">Contact</Link>
                {props.showTrack && <Link href="/track" onClick={close} className="hover:text-[#0A0A0A]">Track order</Link>}
                <Link href={props.isSeller ? "/seller" : "/sell"} onClick={close} className="hover:text-[#0A0A0A]">{props.isSeller ? "Seller panel" : "Sell on JEEVA"}</Link>
              </div>
              <button type="button" onClick={close} className="mt-6 w-full rounded-full bg-[#0A0A0A] py-3 text-[13px] font-medium text-white">Close</button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
