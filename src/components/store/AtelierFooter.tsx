"use client";

import Link from "next/link";
import { useState } from "react";
import { brand } from "@/config/brand";
import { CONSENT_OPEN_EVENT } from "@/lib/cookie-consent";
import SpinningBag from "@/components/store/SpinningBag";
import OpenChatButton from "@/components/store/OpenChatButton";

type FooterLink = { label: string; href: string };
type NavCategory = { id: string; name: string; slug: string; children: { id: string; name: string; slug: string }[] };


/**
 * Footer: a slim white strip (about + browse tabs), then a soft panel with three link columns and the JEEVA wordmark beside a turning bag.
 */
const WHATSAPP = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? "").replace(/[^0-9]/g, "");
const COLOURS = ["Black", "White", "Ivory", "Beige", "Grey", "Navy", "Olive", "Brown", "Red", "Blue", "Green", "Pink"];

export function AtelierFooter(props: {
  description: string;
  discoverHeading: string; customerHeading: string; houseHeading: string;
  discoverLinks: FooterLink[]; customerLinks: FooterLink[]; houseLinks: FooterLink[];
  bottomNote: string;
  categories: NavCategory[];
  isSeller: boolean;
  isOwner: boolean;
}) {
  const [more, setMore] = useState(false);
  const [tab, setTab] = useState<string | null>(null);

  const searches = [...new Set([...props.categories.flatMap((c) => c.children.map((child) => child.name)), ...props.categories.map((c) => c.name)])].slice(0, 16);
  const tabs: { key: string; label: string; items: FooterLink[] }[] = [
    { key: "searches", label: "Popular searches", items: searches.map((q) => ({ label: q, href: `/search?q=${encodeURIComponent(q)}` })) },
    { key: "category", label: "Shop by category", items: props.categories.map((c) => ({ label: c.name, href: `/category/${c.slug}` })) },
    { key: "edit", label: "Shop by edit", items: props.discoverLinks },
    { key: "colour", label: "Shop by colour", items: COLOURS.map((c) => ({ label: c, href: `/search?q=${encodeURIComponent(c)}` })) },
  ].filter((t) => t.items.length > 0);
  const current = tabs.find((t) => t.key === tab);

  const link = "inline-block text-left text-[14px] text-[#5C5C5C] transition duration-200 hover:translate-x-0.5 hover:text-[#0A0A0A]";
  const heading = "text-[17px] font-semibold tracking-[-0.01em] text-[#0A0A0A]";
  const policy = (props.customerLinks.find((l) => /return|refund/i.test(l.label)) ?? { label: "Returns & refunds", href: "/policies/return-refund-policy" });

  return (
    <footer className="bg-[#EFEFEF] px-2 pb-0 pt-6 sm:px-4">
      {/* Slim strip: about + browse tabs */}
      <section className="rounded-[18px] bg-white px-5 py-5 sm:px-7">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 max-w-3xl">
            <h2 className="text-[14px] font-semibold text-[#0A0A0A]">Discover quiet luxury with JEEVA: carefully chosen pieces from independent Indian sellers</h2>
            <p className={`mt-1 text-[13px] leading-6 text-[#5C5C5C] ${more ? "" : "hidden"}`}>{props.description} JEEVA brings together independent Indian sellers and considered pieces in one calm, carefully checked marketplace: clear prices, honest delivery dates and easy returns.</p>
            <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} className="mt-1 text-[13px] text-[#5C5C5C] transition-colors hover:text-[#0A0A0A]">{more ? "Read less" : "Read more…"}</button>
          </div>
          <div role="tablist" aria-label="Browse JEEVA" className="-mx-1 flex gap-1 overflow-x-auto lg:shrink-0">
            {tabs.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} onClick={() => setTab((v) => (v === t.key ? null : t.key))} className={`shrink-0 rounded-full px-3.5 py-2 text-[14px] transition-colors duration-200 ${tab === t.key ? "bg-[#0A0A0A] font-medium text-white" : "text-[#0A0A0A] hover:bg-[#F5F5F5]"}`}>{t.label}</button>
            ))}
          </div>
        </div>
        {current && (
          <div role="tabpanel" aria-label={current.label} className="jeeva-menu-drop mt-4 flex flex-wrap gap-2 border-t border-[#EFEFEF] pt-4">
            {current.items.map((item, i) => <Link key={i} href={item.href} className="rounded-full bg-[#F5F5F5] px-3.5 py-1.5 text-[13px] text-[#333333] transition-colors duration-200 hover:bg-[#0A0A0A] hover:text-white">{item.label}</Link>)}
          </div>
        )}
      </section>

      {/* Main panel */}
      <section className="mt-4 rounded-t-[28px] bg-gradient-to-b from-white to-[#EFEFEF] px-6 pb-6 pt-10 sm:px-12 sm:pt-12">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-[1fr_1fr_1fr_1.7fr]">
          <nav aria-label="Connect with us" className="min-w-0">
            <h2 className={heading}>Connect with us</h2>
            <ul className="mt-5 space-y-3">
              <li><a href="tel:+911324061426" className={link}>Call</a></li>
              {WHATSAPP && <li><a href={`https://wa.me/${WHATSAPP}`} target="_blank" rel="noopener noreferrer" className={link}>Text (WhatsApp)</a></li>}
              <li><a href="mailto:the.jeeva.store@gmail.com" className={link}>Email</a></li>
              <li><OpenChatButton className={link}>Chat with us</OpenChatButton></li>
              <li><Link href="/contact" className={link}>All ways to reach us</Link></li>
            </ul>
          </nav>
          <nav aria-label="Order support" className="min-w-0">
            <h2 className={heading}>Order support</h2>
            <ul className="mt-5 space-y-3">
              <li><Link href={policy.href} className="text-[14px] font-medium uppercase tracking-[0.04em] text-alert underline-offset-4 hover:underline">JEEVA return policy</Link></li>
              <li><Link href="/track" className={link}>Track your order</Link></li>
              <li><Link href="/support" className={link}>Make a return or exchange</Link></li>
              <li><Link href="/policies/shipping-policy" className={link}>Shipping policy</Link></li>
              <li><Link href="/contact#contact-faq" className={link}>FAQs</Link></li>
              <li><Link href="/policies/terms" className={link}>Terms</Link></li>
              <li><Link href="/policies/privacy-policy" className={link}>Privacy</Link></li>
              <li><button type="button" onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))} className={link}>Cookie settings</button></li>
            </ul>
          </nav>
          <nav aria-label="We are JEEVA" className="col-span-2 min-w-0 md:col-span-1">
            <h2 className={heading}>We are JEEVA</h2>
            <ul className="mt-5 space-y-3">
              {[...props.houseLinks.filter((l) => l.href !== "/" && l.href !== "/search"), ...props.discoverLinks.slice(0, 3), { label: props.isSeller ? "Seller panel" : "Sell on JEEVA", href: props.isSeller ? "/seller" : "/sell" }]
                .filter((l, i, all) => all.findIndex((x) => x.href === l.href) === i)
                .map((l) => <li key={l.href}><Link href={l.href} className={link}>{l.label}</Link></li>)}
              {props.isOwner && <li><Link href="/admin/login" className={link}>Admin portal</Link></li>}
            </ul>
          </nav>
          <div className="relative col-span-2 flex min-h-[220px] flex-col items-center justify-end border-t border-[#E3E3E3] pt-6 md:col-span-3 md:items-end lg:col-span-1 lg:border-t-0 lg:pt-0">
            <div className="flex w-full items-center justify-center gap-4 md:justify-end">
              <p aria-hidden="true" className="jeeva-wordmark bg-gradient-to-b from-[#1A1A1A] via-[#4A4A4A] to-[#9A9A9A] bg-clip-text text-[clamp(40px,5vw,64px)] leading-none text-transparent">JEEVA</p>
              <div className="relative">
                <SpinningBag />
                <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1/2 h-3 w-24 -translate-x-1/2 rounded-full bg-black/20 blur-md" />
              </div>
            </div>
            <p className="mt-4 text-center text-[11px] uppercase tracking-[0.06em] text-[#333333] md:text-right">© {new Date().getFullYear()} {brand.name}. All rights reserved</p>
          </div>
        </div>
        <p className="mt-8 border-t border-[#D9D9D9] pt-4 text-[12px] text-[#8A8A8A]">{props.bottomNote}</p>
      </section>
    </footer>
  );
}
