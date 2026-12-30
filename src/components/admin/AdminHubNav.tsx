"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Tab bar for pages that belong together (one sidebar entry, several screens), like a seller-central hub.
 * It appears at the top of each page in a hub and is hidden everywhere else.
 */
type Hub = { title: string; tabs: { href: string; label: string }[] };

export const HUBS: Hub[] = [
  {
    title: "Orders",
    tabs: [
      { href: "/admin/orders", label: "Orders" },
      { href: "/admin/sla", label: "SLA monitor" },
    ],
  },
  {
    title: "Shipping",
    tabs: [
      { href: "/admin/shipping", label: "Shipments" },
      { href: "/admin/shipping/pickup-addresses", label: "Pickup addresses" },
      { href: "/admin/automation", label: "Shipping automation" },
    ],
  },
  {
    title: "Reconciliation",
    tabs: [
      { href: "/admin/reconciliation", label: "Payment reconciliation" },
      { href: "/admin/settlements", label: "Razorpay settlement file" },
    ],
  },
  {
    title: "Storefront",
    tabs: [
      { href: "/admin/storefront-studio", label: "Studio" },
      { href: "/admin/home-hero", label: "Homepage hero" },
      { href: "/admin/announcement", label: "Announcement bar" },
      { href: "/admin/fashion-runway", label: "Fashion arrivals" },
      { href: "/admin/banners", label: "Banners" },
      { href: "/admin/festival-animations", label: "Festival animations" },
    ],
  },
  {
    title: "Sellers",
    tabs: [
      { href: "/admin/seller-manage", label: "All sellers" },
      { href: "/admin/sellers", label: "Profiles, commission & pickup" },
      { href: "/admin/seller-applications", label: "Applications" },
      { href: "/admin/seller-approvals", label: "Listing approvals" },
      { href: "/admin/seller-cancellations", label: "Cancellation requests" },
      { href: "/admin/promotions", label: "Seller promotions" },
      { href: "/admin/seller-commissions", label: "Commission defaults" },
      { href: "/admin/finance/suppliers", label: "Settlements" },
      { href: "/admin/seller-portal", label: "Portal settings" },
    ],
  },
  {
    title: "System",
    tabs: [
      { href: "/admin/readiness", label: "System health" },
      { href: "/admin/integrations", label: "Integrations" },
      { href: "/admin/notifications", label: "Notifications" },
      { href: "/admin/security", label: "Security" },
    ],
  },
];

const matches = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + "/");

export default function AdminHubNav({ ownerView }: { ownerView: boolean }) {
  const pathname = usePathname();
  if (!ownerView) return null;
  const hub = HUBS.find((h) => h.tabs.some((tab) => matches(pathname, tab.href)));
  if (!hub) return null;
  // The most specific tab wins, so /admin/shipping/pickup-addresses does not also light up Shipments.
  const activeHref = hub.tabs.filter((tab) => matches(pathname, tab.href)).sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav aria-label={`${hub.title} sections`} className="mx-auto max-w-[1600px] px-4 pt-6 sm:px-6 lg:px-8">
      <p className="mb-2 text-[9px] uppercase tracking-[0.22em] text-[#887B67]">{hub.title}</p>
      <div className="flex gap-1 overflow-x-auto border-b border-[#B99A68]/20">
        {hub.tabs.map((tab) => {
          const active = tab.href === activeHref;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`-mb-px shrink-0 whitespace-nowrap border-b-2 px-4 py-2.5 text-xs transition ${active ? "border-[#E7C990] text-[#E7C990]" : "border-transparent text-[#A7A198] hover:text-[#F5F0E7]"}`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
