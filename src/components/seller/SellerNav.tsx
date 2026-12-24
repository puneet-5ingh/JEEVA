"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export type SellerLang = "en" | "hi";
const LANG_COOKIE = "seller_lang";

const copy: Record<SellerLang, Record<string, string>> = {
  en: {
    Overview: "Overview", Dashboard: "Dashboard", "Daily sales": "Daily sales", "Store profile": "Store profile",
    Fulfilment: "Fulfilment", "Dispatch queue": "Dispatch queue", Orders: "Orders", Inventory: "Inventory", Shipments: "Shipments", Returns: "Returns",
    "Catalogue & money": "Catalogue & money", Products: "Products", "Product approval": "Product approval", "Finance & earnings": "Finance & earnings", Payouts: "Payouts",
    Customers: "Customers", Reviews: "Reviews", Support: "Support", Reports: "Reports & exports",
    Account: "Account", Notifications: "Notifications", Settings: "Settings", Security: "Security", Help: "Help & documentation",
    "Seller console": "Seller console", Language: "Language", Collapse: "Collapse menu", Expand: "Expand menu", Menu: "Menu",
  },
  hi: {
    Overview: "सारांश", Dashboard: "डैशबोर्ड", "Daily sales": "रोज़ की बिक्री", "Store profile": "स्टोर प्रोफ़ाइल",
    Fulfilment: "ऑर्डर पूर्ति", "Dispatch queue": "डिस्पैच सूची", Orders: "ऑर्डर", Inventory: "स्टॉक", Shipments: "शिपमेंट", Returns: "रिटर्न",
    "Catalogue & money": "कैटलॉग और पैसा", Products: "प्रोडक्ट", "Product approval": "प्रोडक्ट मंज़ूरी", "Finance & earnings": "वित्त और कमाई", Payouts: "भुगतान",
    Customers: "ग्राहक", Reviews: "समीक्षाएँ", Support: "सहायता", Reports: "रिपोर्ट और एक्सपोर्ट",
    Account: "खाता", Notifications: "सूचनाएँ", Settings: "सेटिंग्स", Security: "सुरक्षा", Help: "मदद और दस्तावेज़",
    "Seller console": "सेलर कंसोल", Language: "भाषा", Collapse: "मेनू छोटा करें", Expand: "मेनू बड़ा करें", Menu: "मेनू",
  },
};

type NavLink = { href: string; label: string; icon: string; countKey?: string };
type NavGroup = { title: string; links: NavLink[] };

export const groups: NavGroup[] = [
  { title: "Overview", links: [
    { href: "/seller", label: "Dashboard", icon: "◫" },
    { href: "/seller/sales", label: "Daily sales", icon: "◷" },
    { href: "/seller/store", label: "Store profile", icon: "⌂" },
  ] },
  { title: "Fulfilment", links: [
    { href: "/seller/dispatch", label: "Dispatch queue", icon: "⇄", countKey: "dispatch" },
    { href: "/seller/orders", label: "Orders", icon: "▤", countKey: "newOrders" },
    { href: "/seller/shipments", label: "Shipments", icon: "➜" },
    { href: "/seller/inventory", label: "Inventory", icon: "▦", countKey: "lowStock" },
    { href: "/seller/returns", label: "Returns", icon: "↩" },
    { href: "/seller/disputes", label: "Disputes", icon: "⚑" },
  ] },
  { title: "Catalogue & money", links: [
    { href: "/seller/products", label: "Products", icon: "◇" },
    { href: "/seller/promotions", label: "Promotions", icon: "%" },
    { href: "/seller/approvals", label: "Product approval", icon: "✓" },
    { href: "/seller/finance", label: "Finance & earnings", icon: "₹" },
    { href: "/seller/payouts", label: "Payouts", icon: "₱" },
  ] },
  { title: "Customers", links: [
    { href: "/seller/reviews", label: "Reviews", icon: "★" },
    { href: "/seller/questions", label: "Questions", icon: "❓" },
    { href: "/seller/support", label: "Support", icon: "?" },
    { href: "/seller/reports", label: "Reports", icon: "⬇" },
  ] },
  { title: "Account", links: [
    { href: "/seller/notifications", label: "Notifications", icon: "●", countKey: "unread" },
    { href: "/seller/settings", label: "Settings", icon: "⚙" },
    { href: "/seller/team", label: "Team members", icon: "⚇" },
    { href: "/seller/security", label: "Security", icon: "◉" },
    { href: "/seller/help", label: "Help", icon: "i" },
  ] },
];

function isActive(pathname: string, href: string) {
  if (href === "/seller") return pathname === "/seller";
  return pathname === href || pathname.startsWith(href + "/");
}

export function LanguageToggle({ value, onChange }: { value: SellerLang; onChange: (lang: SellerLang) => void }) {
  const options: { code: SellerLang; label: string }[] = [
    { code: "en", label: "English" },
    { code: "hi", label: "हिन्दी" },
  ];
  return (
    <div role="group" aria-label={copy[value].Language} className="mx-4 mb-4 flex border border-[#0A0A0A]/30">
      {options.map((option) => (
        <button key={option.code} type="button" aria-pressed={value === option.code} onClick={() => onChange(option.code)}
          className={`flex-1 px-3 py-2 text-[11px] tracking-wide transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] ${value === option.code ? "bg-[#0A0A0A] font-semibold text-[#FFFFFF]" : "text-[#333333] hover:bg-black/5 hover:text-[#0A0A0A]"}`}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default function SellerNav({ collapsed = false, counts = {}, onNavigate }: { collapsed?: boolean; counts?: Record<string, number>; onNavigate?: () => void }) {
  const pathname = usePathname() ?? "/seller";
  const [lang, setLang] = useState<SellerLang>("en");
  const [closed, setClosed] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const saved = document.cookie.split("; ").find((row) => row.startsWith(LANG_COOKIE + "="))?.split("=")[1];
    if (saved === "hi" || saved === "en") setLang(saved);
  }, []);

  function changeLang(next: SellerLang) {
    setLang(next);
    document.cookie = `${LANG_COOKIE}=${next}; path=/seller; max-age=31536000; samesite=lax`;
    document.documentElement.lang = next === "hi" ? "hi" : "en";
  }

  const t = copy[lang];
  return (
    <>
      <div className={collapsed ? "pt-1" : "pt-1"}>
        {!collapsed && <LanguageToggle value={lang} onChange={changeLang} />}
      </div>
      <nav aria-label="Seller navigation" className="px-2 pb-6">
        {groups.map((group) => {
          const isClosed = !!closed[group.title];
          return (
            <div key={group.title} className="mb-3">
              {!collapsed && (
                <button type="button" aria-expanded={!isClosed} onClick={() => setClosed((c) => ({ ...c, [group.title]: !isClosed }))}
                  className="mb-1 flex w-full items-center justify-between px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.22em] text-[#8A8A8A] hover:text-[#0A0A0A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A]">
                  <span>{t[group.title] ?? group.title}</span>
                  <span aria-hidden="true">{isClosed ? "+" : "−"}</span>
                </button>
              )}
              {(!isClosed || collapsed) && (
                <ul className="space-y-0.5">
                  {group.links.map((link) => {
                    const active = isActive(pathname, link.href);
                    const count = link.countKey ? counts[link.countKey] ?? 0 : 0;
                    return (
                      <li key={link.href}>
                        <Link href={link.href} aria-current={active ? "page" : undefined} title={collapsed ? (t[link.label] ?? link.label) : undefined} onClick={onNavigate}
                          className={`relative flex items-center gap-3 rounded-sm px-3 py-2.5 text-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0A0A0A] ${active ? "bg-[#0A0A0A]/15 text-[#0A0A0A]" : "text-[#333333] hover:bg-black/5 hover:text-[#0A0A0A]"} ${collapsed ? "justify-center" : ""}`}>
                          {active && <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-0.5 bg-[#0A0A0A]" />}
                          <span aria-hidden="true" className="w-4 text-center text-base">{link.icon}</span>
                          <span className={collapsed ? "sr-only" : "flex-1 whitespace-nowrap"}>{t[link.label] ?? link.label}</span>
                          {count > 0 && !collapsed && <span className="ml-auto min-w-[20px] rounded-full bg-[#0A0A0A] px-1.5 text-center text-[10px] font-semibold text-[#FFFFFF]">{count > 99 ? "99+" : count}</span>}
                          {count > 0 && collapsed && <span aria-hidden="true" className="absolute right-1 top-1 h-2 w-2 rounded-full bg-[#0A0A0A]" />}
                          {count > 0 && <span className="sr-only">, {count} new</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
    </>
  );
}
