"use client";

import type React from "react";

import Link from "next/link";
import { useState } from "react";
import { brand } from "@/config/brand";
import { CONSENT_OPEN_EVENT } from "@/lib/cookie-consent";
import SpinningBag from "@/components/store/SpinningBag";

type FooterLink = { label: string; href: string };
type NavCategory = { id: string; name: string; slug: string; children: { id: string; name: string; slug: string }[] };


/**
 * Monochrome footer: wordmark + About JEEVA button, link columns, contact, signup, a small turning bag.
 */
const WHATSAPP = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? "").replace(/[^0-9]/g, "");
const ic = (d: string) => <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const CONTACTS: { label: string; value: string; href: string; icon: React.ReactNode; external?: boolean }[] = [
  { label: "Email", value: "the.jeeva.store@gmail.com", href: "mailto:the.jeeva.store@gmail.com", icon: ic("M3 6.5h18v11H3zM3.5 7l8.5 6.5L20.5 7") },
  { label: "Phone", value: "+91 1324061426", href: "tel:+911324061426", icon: ic("M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z") },
  ...(WHATSAPP ? [{ label: "WhatsApp", value: "Chat with us", href: `https://wa.me/${WHATSAPP}`, external: true, icon: ic("M4 20l1.3-3.9A8 8 0 1 1 8 18.9L4 20Z") }] : []),
];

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
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");


  async function subscribe(event: React.FormEvent) {
    event.preventDefault();
    setStatus("busy");
    setMessage("");
    const response = await fetch("/api/store/newsletter", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => null);
    const data = (await response?.json().catch(() => ({}))) as { error?: string } | undefined;
    if (!response?.ok) { setStatus("error"); setMessage(data?.error ?? "Could not sign you up. Try again."); return; }
    setStatus("done");
    setMessage("Thank you. You are on the JEEVA list.");
    setEmail("");
  }

  const link = "text-[13px] text-[#5C5C5C] underline-offset-4 transition-colors duration-200 hover:text-[#0A0A0A] hover:underline";
  const column = (heading: string, items: FooterLink[]) => (
    <nav aria-label={heading} className="min-w-0">
      <h2 className="text-[14px] font-bold text-[#0A0A0A]">{heading}</h2>
      <ul className="mt-3 space-y-2.5">{items.map((item, i) => <li key={i}><Link href={item.href} className={link}>{item.label}</Link></li>)}</ul>
    </nav>
  );

  return (
    <footer className="bg-[#EFEFEF] px-2 pb-0 pt-6 sm:px-4">

      {/* Big panel */}
      <section className="rounded-t-[24px] bg-gradient-to-b from-white to-[#EFEFEF] px-5 pb-4 pt-7 sm:px-8">
        <div className="mb-7 flex flex-wrap items-start justify-between gap-4 border-b border-[#D9D9D9] pb-6">
          <p aria-hidden="true" className="jeeva-wordmark pt-1.5 text-[26px] leading-none text-[#0A0A0A]">JEEVA</p>
          <div className="w-full max-w-xl sm:w-auto sm:text-right">
            <button type="button" onClick={() => setMore((v) => !v)} aria-expanded={more} aria-controls="footer-about" className={`inline-flex h-10 items-center gap-3 rounded-full border px-5 text-[13px] font-semibold transition-colors duration-200 ${more ? "border-[#0A0A0A] bg-[#0A0A0A] text-white" : "border-[#0A0A0A]/15 bg-[#F5F5F5] text-[#0A0A0A] hover:border-[#0A0A0A]"}`}>
              About JEEVA
              <svg viewBox="0 0 16 16" className={`h-3 w-3 transition-transform duration-300 ${more ? "rotate-45" : ""}`} aria-hidden="true"><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
            </button>
            <div id="footer-about" hidden={!more} className="mt-3 rounded-[14px] bg-[#F5F5F5] px-4 py-3 text-left">
              <p className="text-[13px] leading-6 text-[#5C5C5C]">{props.description} JEEVA brings together independent Indian sellers and considered pieces in one calm, carefully checked marketplace: clear prices, honest delivery dates and easy returns.</p>
              <Link href="/about" className="mt-2 inline-block text-[12px] font-medium text-[#0A0A0A] underline underline-offset-4">Our story</Link>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-7 md:grid-cols-3 lg:grid-cols-[1fr_1fr_1fr_1.25fr_1.35fr]">
          {column(props.discoverHeading, props.discoverLinks)}
          {column(props.customerHeading, props.customerLinks.filter((item) => item.href !== "/contact"))}
          {column(props.houseHeading, [...props.houseLinks, { label: props.isSeller ? "Seller panel" : "Sell on JEEVA", href: props.isSeller ? "/seller" : "/sell" }])}
          <section aria-labelledby="footer-contact" className="col-span-2 md:col-span-1">
            <h2 id="footer-contact" className="text-[14px] font-bold text-[#0A0A0A]">Contact us</h2>
            <p className="mt-2 text-[13px] leading-6 text-[#5C5C5C]">Questions about an order, a size or a seller? Write or call us.</p>
            <ul className="mt-4 space-y-2">
              {CONTACTS.map((c) => (
                <li key={c.label}>
                  <a href={c.href} target={c.external ? "_blank" : undefined} rel={c.external ? "noopener noreferrer" : undefined} className="group flex items-center gap-3 rounded-[12px] border border-[#0A0A0A]/[0.08] bg-white/70 px-3 py-2.5 transition duration-200 hover:border-[#0A0A0A]/40 hover:bg-white">
                    <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#0A0A0A] text-white">{c.icon}</span>
                    <span className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-[0.16em] text-[#8A8A8A]">{c.label}</span>
                      <span className="block truncate text-[13px] text-[#0A0A0A]">{c.value}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
            <Link href="/contact" className="mt-3 inline-block text-[12px] text-[#5C5C5C] underline underline-offset-4 hover:text-[#0A0A0A]">All ways to reach us</Link>
          </section>
          <div className="col-span-2 md:col-span-2 lg:col-span-1">
            <h2 className="text-[14px] font-bold text-[#0A0A0A]">Stay in the know</h2>
            <p className="mt-2 text-[13px] leading-6 text-[#5C5C5C]">New pieces, quiet offers and edits. No noise.</p>
            <form onSubmit={(e) => void subscribe(e)} className="mt-4 flex items-end gap-3">
              <label className="sr-only" htmlFor="footer-email">Email address</label>
              <input id="footer-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" autoComplete="email" className="min-w-0 flex-1 border-0 border-b border-[#0A0A0A] bg-transparent px-0 py-2 text-[14px] text-[#0A0A0A] placeholder:text-[#8A8A8A] focus:border-b-2 focus:outline-none focus:ring-0" />
              <button type="submit" disabled={status === "busy"} className="pb-2 text-[13px] font-semibold text-[#0A0A0A] underline-offset-4 hover:underline disabled:opacity-50">{status === "busy" ? "…" : "Sign up"}</button>
            </form>
            {message && <p role={status === "error" ? "alert" : "status"} className={`mt-2 text-[12px] ${status === "error" ? "text-[#B42318]" : "text-[#333333]"}`}>{message}</p>}
            <div className="mt-4 flex justify-end">
              <div className="h-[119px] w-[105px]"><div className="h-[170px] w-[150px] origin-top-left scale-[0.7]"><SpinningBag /></div></div>
            </div>
          </div>
        </div>


        <div className="mt-4 flex flex-col gap-3 border-t border-[#D9D9D9] pt-4 text-[12px] text-[#8A8A8A] md:flex-row md:items-center md:justify-between">
          <span>© {new Date().getFullYear()} {brand.name}. {props.bottomNote}</span>
          <nav aria-label="Policies" className="flex flex-wrap gap-x-4 gap-y-2">
            <Link href="/policies/privacy-policy" className="hover:text-[#0A0A0A] hover:underline underline-offset-4">Privacy</Link>
            <Link href="/policies/terms" className="hover:text-[#0A0A0A] hover:underline underline-offset-4">Terms</Link>
            <Link href="/policies/shipping-policy" className="hover:text-[#0A0A0A] hover:underline underline-offset-4">Shipping</Link>
            <Link href="/policies/return-refund-policy" className="hover:text-[#0A0A0A] hover:underline underline-offset-4">Returns &amp; refunds</Link>
            <button type="button" onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))} className="hover:text-[#0A0A0A] hover:underline underline-offset-4">Cookie settings</button>
            {props.isOwner && <Link href="/admin/login" className="hover:text-[#0A0A0A] hover:underline underline-offset-4">Admin portal</Link>}
          </nav>
        </div>
      </section>
    </footer>
  );
}
