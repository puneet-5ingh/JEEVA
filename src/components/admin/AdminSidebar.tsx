"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import OwnerDashboardActions from "@/components/admin/OwnerDashboardActions";
import OwnerGlobalSearch from "@/components/admin/OwnerGlobalSearch";

/** `also`: other pages of the same hub that keep this link highlighted. */
type NavLink = { href: string; label: string; icon: string; also?: string[] };
type NavGroup = { title: string; links: NavLink[] };

// Grouped like a marketplace back office: run the business, then catalogue, sellers, money and the storefront.
// Related pages (seller tools, system checks) are reached from the tab bar at the top of each hub page.
export const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    title: "Overview",
    links: [
      { href: "/admin", label: "Dashboard", icon: "◫" },
      { href: "/admin/marketplace", label: "Marketplace health", icon: "⚖" },
      { href: "/admin/analytics", label: "Visitor analytics", icon: "◎" },
      { href: "/admin/sla", label: "SLA monitor", icon: "◷" },
      { href: "/admin/ai", label: "AI Command Center", icon: "✺" },
    ],
  },
  {
    title: "Orders & fulfilment",
    links: [
      { href: "/admin/orders", label: "Orders", icon: "▤" },
      { href: "/admin/returns", label: "Returns & refunds", icon: "↩" },
      { href: "/admin/disputes", label: "Disputes", icon: "⚑" },
      { href: "/admin/shipping", label: "Shipments", icon: "⌁" },
      { href: "/admin/automation", label: "Shipping automation", icon: "↻" },
      { href: "/admin/warehouse", label: "Warehouse", icon: "▦" },
      { href: "/admin/shipping/pickup-addresses", label: "Pickup addresses", icon: "⌖" },
    ],
  },
  {
    title: "Catalogue",
    links: [
      { href: "/admin/products", label: "Products", icon: "◇" },
      { href: "/admin/categories", label: "Categories", icon: "▦" },
      { href: "/admin/brands", label: "Brands", icon: "◈" },
      { href: "/admin/collections", label: "Collections", icon: "❖" },
      { href: "/admin/inventory", label: "Inventory", icon: "▥" },
      { href: "/admin/size-guides", label: "Size guides", icon: "⇲" },
      { href: "/admin/moderation", label: "Reviews & reports", icon: "★" },
      { href: "/admin/questions", label: "Customer Q&A", icon: "?" },
    ],
  },
  {
    title: "Marketing",
    links: [
      { href: "/admin/deals", label: "Deals & flash sales", icon: "⚡" },
      { href: "/admin/coupons", label: "Coupons", icon: "%" },
      { href: "/admin/promotions", label: "Seller promotions", icon: "✦" },
      { href: "/admin/banners", label: "Banners", icon: "▭" },
    ],
  },
  {
    title: "Customers",
    links: [
      { href: "/admin/customers", label: "Customers", icon: "♙" },
      { href: "/admin/support", label: "Support", icon: "✉" },
      { href: "/admin/faqs", label: "Help & FAQ", icon: "ⓘ" },
      { href: "/admin/chat-answers", label: "Chat answers", icon: "✉" },
    ],
  },
  {
    title: "Sellers",
    links: [
      { href: "/admin/seller-manage", label: "Sellers", icon: "♧", also: ["/admin/sellers", "/admin/seller-cancellations", "/admin/seller-commissions", "/admin/seller-portal"] },
      { href: "/admin/seller-applications", label: "Seller applications", icon: "✎" },
      { href: "/admin/seller-approvals", label: "Listing approvals", icon: "✓" },
    ],
  },
  {
    title: "Finance",
    links: [
      { href: "/admin/finance", label: "Finance", icon: "₹" },
      { href: "/admin/payments", label: "Payments", icon: "◎" },
      { href: "/admin/finance/cod-remittances", label: "COD remittances", icon: "⇆" },
      { href: "/admin/finance/suppliers", label: "Seller settlements", icon: "⚖" },
      { href: "/admin/reconciliation", label: "Reconciliation", icon: "⇄" },
      { href: "/admin/settlements", label: "Razorpay settlement", icon: "⛁" },
      { href: "/admin/tax-report", label: "GST report", icon: "§" },
      { href: "/admin/settings/payment-gateway", label: "Payment gateway", icon: "⚙" },
    ],
  },
  {
    title: "Storefront",
    links: [
      { href: "/admin/storefront-studio", label: "Storefront studio", icon: "✧" },
      { href: "/admin/home-hero", label: "Homepage hero", icon: "▣" },
      { href: "/admin/announcement", label: "Announcement bar", icon: "✦" },
      { href: "/admin/fashion-runway", label: "Fashion arrivals", icon: "♧" },
      { href: "/admin/festival-animations", label: "Festival animations", icon: "✦" },
    ],
  },
  {
    title: "Settings & system",
    links: [
      { href: "/admin/store-settings", label: "Delivery & policies", icon: "⚙" },
      { href: "/admin/readiness", label: "System health", icon: "✓", also: ["/admin/integrations", "/admin/notifications"] },
      { href: "/admin/security", label: "Security centre", icon: "⌑" },
      { href: "/admin/staff", label: "Staff & permissions", icon: "⚿" },
      { href: "/admin/profile", label: "Admin profile", icon: "◎" },
    ],
  },
];

function isActive(pathname: string, href: string, also: string[] = []) {
  if (href === "/admin") return pathname === "/admin";
  return [href, ...also].some((path) => pathname === path || pathname.startsWith(path + "/"));
}

/**
 * `staffPaths` = null for the owner (full menu). For staff, only links whose
 * path matches an allowed prefix are shown (pages are also guarded server-side).
 */
export default function AdminSidebar({ staffPaths = null, badges = {} }: { staffPaths?: string[] | null; badges?: Record<string, number> }) {
  const pathname = usePathname();
  if (pathname === "/admin/login" || pathname === "/admin/two-factor") return null;

  const visibleGroups: NavGroup[] =
    staffPaths === null
      ? ADMIN_NAV_GROUPS
      : [
          { title: "Staff", links: [{ href: "/admin/staff-home", label: "Staff home", icon: "◫" }] },
          ...ADMIN_NAV_GROUPS
            .map((group) => ({ ...group, links: group.links.filter((link) => staffPaths.some((prefix) => link.href === prefix)) }))
            .filter((group) => group.links.length > 0),
        ];

  return (
    <aside aria-label="Admin sidebar" className="jeeva-liquid-dark z-30 w-full shrink-0 border-b border-[#B99A68]/10 lg:sticky lg:top-0 lg:h-screen lg:w-[264px] lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between gap-3 px-5 py-5 lg:block lg:px-6 lg:py-7">
        <Link href={staffPaths === null ? "/admin" : "/admin/staff-home"} className="block rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C990]">
          <span className="font-display text-2xl tracking-[0.22em] text-[#F5F0E7]">JEEVA</span>
          <span className="mt-1 block text-[9px] uppercase tracking-[0.28em] text-[#B99A68]">{staffPaths === null ? "Owner administration" : "Staff console"}</span>
        </Link>
        {staffPaths === null && (
          <button type="button" onClick={() => window.dispatchEvent(new Event("jeeva:open-command-palette"))} className="mt-4 hidden w-full items-center justify-between border border-[#B99A68]/30 px-3 py-2 text-left text-[11px] text-[#A7A198] transition hover:border-[#E7C990]/60 hover:text-[#E7C990] lg:flex">
            <span>Quick search…</span><kbd className="border border-white/15 px-1.5 text-[10px]">Ctrl K</kbd>
          </button>
        )}
        <div className="lg:hidden"><OwnerDashboardActions /></div>
      </div>
      {staffPaths === null && <OwnerGlobalSearch />}

      <nav aria-label="Admin navigation" className="flex gap-6 overflow-x-auto px-4 pb-4 lg:block lg:space-y-6 lg:px-4 lg:pb-6">
        {visibleGroups.map((group) => (
          <div key={group.title} className="shrink-0 lg:w-full">
            <p className="mb-2 px-3 text-[9px] font-semibold uppercase tracking-[0.22em] text-[#887B67]">{group.title}</p>
            <ul className="flex gap-1 lg:block">
              {group.links.map((link) => {
                const active = isActive(pathname, link.href, link.also);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex items-center gap-3 whitespace-nowrap rounded-sm px-3 py-2.5 text-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C990] ${
                        active ? "bg-[#B99A68]/15 text-[#F5F0E7]" : "text-[#D6CFC4] hover:bg-black/5 hover:text-[#F5F0E7]"
                      }`}
                    >
                      {active && <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-0.5 bg-[#E7C990]" />}
                      <span aria-hidden="true" className="w-4 text-center text-base">{link.icon}</span>
                      {link.label}
                      {(badges[link.href] ?? 0) > 0 && (
                        <span className="ml-auto min-w-[20px] rounded-full bg-[#D4AF72] px-1.5 py-0.5 text-center text-[10px] font-semibold leading-none text-[#090909]" aria-label={`${badges[link.href]} waiting`}>
                          {badges[link.href]}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="hidden border-t border-[#B99A68]/15 p-4 lg:block"><OwnerDashboardActions /></div>
      <div className="hidden px-6 pb-6 text-[10px] leading-5 text-[#716B62] lg:block">JEEVA private store console<br />All prices displayed in INR</div>
    </aside>
  );
}
