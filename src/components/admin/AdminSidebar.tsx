"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import OwnerDashboardActions from "@/components/admin/OwnerDashboardActions";
import OwnerGlobalSearch from "@/components/admin/OwnerGlobalSearch";

type NavLink = { href: string; label: string; icon: string };
type NavGroup = { title: string; links: NavLink[] };

const groups: NavGroup[] = [
  {
    title: "Overview",
    links: [
      { href: "/admin", label: "Dashboard", icon: "◫" },
      { href: "/admin/operations", label: "Operations overview", icon: "◈" },
      { href: "/admin/sla", label: "SLA monitor", icon: "◷" },
      { href: "/admin/reconciliation", label: "Reconciliation", icon: "⇄" },
      { href: "/admin/settlements", label: "Razorpay settlement", icon: "₹" },
      { href: "/admin/intelligence", label: "Business intelligence", icon: "✧" },
      { href: "/admin/analytics", label: "Visitor analytics", icon: "◎" },
      { href: "/admin/readiness", label: "Production readiness", icon: "✓" },
    ],
  },
  {
    title: "Sales & customers",
    links: [
      { href: "/admin/orders", label: "Orders", icon: "▤" },
      { href: "/admin/automation", label: "Shipping automation", icon: "↻" },
      { href: "/admin/promotions", label: "Seller promotions", icon: "%" },
      { href: "/admin/customers", label: "Customers", icon: "♙" },
      { href: "/admin/coupons", label: "Coupons", icon: "%" },
      { href: "/admin/returns", label: "Returns & refunds", icon: "↩" },
      { href: "/admin/support", label: "Support", icon: "✉" },
      { href: "/admin/notifications", label: "Notifications", icon: "◉" },
    ],
  },
  {
    title: "Catalogue & stock",
    links: [
      { href: "/admin/products", label: "Products", icon: "◇" },
      { href: "/admin/categories", label: "Categories", icon: "▦" },
      { href: "/admin/inventory", label: "Inventory", icon: "▥" },
    ],
  },
  {
    title: "Fulfilment",
    links: [
      { href: "/admin/shipping", label: "Shipping", icon: "⌁" },
      { href: "/admin/shipping/pickup-addresses", label: "Pickup addresses", icon: "⌖" },
      { href: "/admin/warehouse", label: "Warehouse", icon: "▦" },
    ],
  },
  {
    title: "Finance & payments",
    links: [
      { href: "/admin/finance", label: "Finance", icon: "₹" },
      { href: "/admin/finance/cod-remittances", label: "COD remittances", icon: "⇆" },
      { href: "/admin/payments", label: "Payment monitoring", icon: "◎" },
      { href: "/admin/settings/payment-gateway", label: "Payment gateway", icon: "⛁" },
    ],
  },
  {
    title: "Suppliers & sellers",
    links: [
      { href: "/admin/sellers", label: "Suppliers", icon: "♧" },
      { href: "/admin/seller-products", label: "Supplier mapping", icon: "⇄" },
      { href: "/admin/finance/suppliers", label: "Supplier settlements", icon: "⚖" },
      { href: "/admin/seller-applications", label: "Seller applications", icon: "✦" },
      { href: "/admin/seller-approvals", label: "Seller approvals", icon: "✓" },
      { href: "/admin/seller-cancellations", label: "Seller cancellations", icon: "✕" },
      { href: "/admin/seller-manage", label: "Seller management", icon: "◎" },
      { href: "/admin/seller-portal", label: "Seller portal", icon: "◉" },
      { href: "/admin/seller-commissions", label: "Commission defaults", icon: "%" },
    ],
  },
  {
    title: "Storefront",
    links: [
      { href: "/admin/storefront-studio", label: "Storefront studio", icon: "✧" },
      { href: "/admin/festival-animations", label: "Festival animations", icon: "✦" },
      { href: "/admin/fashion-runway", label: "Fashion arrivals", icon: "♧" },
      { href: "/admin/announcement", label: "Announcement bar", icon: "✦" },
      { href: "/admin/home-hero", label: "Homepage hero", icon: "▣" },
    ],
  },
  {
    title: "Settings & team",
    links: [
      { href: "/admin/store-settings", label: "Delivery & policies", icon: "⚙" },
      { href: "/admin/integrations", label: "Integrations", icon: "⇄" },
      { href: "/admin/security", label: "Security centre", icon: "⌑" },
      { href: "/admin/staff", label: "Staff & permissions", icon: "⚿" },
      { href: "/admin/profile", label: "Admin profile", icon: "◎" },
    ],
  },
];

function isActive(pathname: string, href: string) {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * `staffPaths` = null for the owner (full menu). For staff, only links whose
 * path matches an allowed prefix are shown (pages are also guarded server-side).
 */
export default function AdminSidebar({ staffPaths = null }: { staffPaths?: string[] | null }) {
  const pathname = usePathname();
  if (pathname === "/admin/login" || pathname === "/admin/two-factor") return null;

  const visibleGroups: NavGroup[] =
    staffPaths === null
      ? groups
      : [
          { title: "Staff", links: [{ href: "/admin/staff-home", label: "Staff home", icon: "◫" }] },
          ...groups
            .map((group) => ({ ...group, links: group.links.filter((link) => staffPaths.some((prefix) => link.href === prefix)) }))
            .filter((group) => group.links.length > 0),
        ];

  return (
    <aside aria-label="Admin sidebar" className="z-30 w-full shrink-0 border-b border-[#B99A68]/25 bg-[#0D0D0C] lg:sticky lg:top-0 lg:h-screen lg:w-[264px] lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between gap-3 px-5 py-5 lg:block lg:px-6 lg:py-7">
        <Link href={staffPaths === null ? "/admin" : "/admin/staff-home"} className="block rounded-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C990]">
          <span className="font-display text-2xl tracking-[0.22em] text-[#F5F0E7]">JEEVA</span>
          <span className="mt-1 block text-[9px] uppercase tracking-[0.28em] text-[#B99A68]">{staffPaths === null ? "Owner administration" : "Staff console"}</span>
        </Link>
        <div className="lg:hidden"><OwnerDashboardActions /></div>
      </div>
      {staffPaths === null && <OwnerGlobalSearch />}

      <nav aria-label="Admin navigation" className="flex gap-6 overflow-x-auto px-4 pb-4 lg:block lg:space-y-6 lg:px-4 lg:pb-6">
        {visibleGroups.map((group) => (
          <div key={group.title} className="shrink-0 lg:w-full">
            <p className="mb-2 px-3 text-[9px] font-semibold uppercase tracking-[0.22em] text-[#887B67]">{group.title}</p>
            <ul className="flex gap-1 lg:block">
              {group.links.map((link) => {
                const active = isActive(pathname, link.href);
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex items-center gap-3 whitespace-nowrap rounded-sm px-3 py-2.5 text-xs transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E7C990] ${
                        active ? "bg-[#B99A68]/15 text-[#E7C990]" : "text-[#B8B0A4] hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      {active && <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-0.5 bg-[#E7C990]" />}
                      <span aria-hidden="true" className="w-4 text-center text-base">{link.icon}</span>
                      {link.label}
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
