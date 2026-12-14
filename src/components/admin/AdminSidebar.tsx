"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import OwnerDashboardActions from "@/components/admin/OwnerDashboardActions";
import OwnerGlobalSearch from "@/components/admin/OwnerGlobalSearch";

const groups = [
  { title: "Overview", links: [{ href: "/admin", label: "Dashboard", icon: "◫" }, { href: "/admin/intelligence", label: "Business intelligence", icon: "✧" }, { href: "/admin/readiness", label: "Production readiness", icon: "✓" }, { href: "/admin/integrations", label: "Integrations", icon: "⇄" }, { href: "/admin/security", label: "Security centre", icon: "⌑" }] },
  { title: "Catalogue", links: [
    { href: "/admin/products", label: "Products", icon: "◇" },
    { href: "/admin/categories", label: "Categories", icon: "▦" },
  ]},
  { title: "Operations", links: [
    { href: "/admin/operations", label: "Operations overview", icon: "◈" },
    { href: "/admin/orders", label: "Orders", icon: "▤" },
    { href: "/admin/customers", label: "Customers", icon: "♙" },
    { href: "/admin/inventory", label: "Inventory", icon: "▥" },
    { href: "/admin/shipping", label: "Shipping", icon: "⌁" },
    { href: "/admin/returns", label: "Returns & refunds", icon: "↩" },
    { href: "/admin/finance", label: "Finance", icon: "₹" },
    { href: "/admin/finance/cod-remittances", label: "COD remittances", icon: "⇆" },
    { href: "/admin/finance/suppliers", label: "Supplier settlements", icon: "⚖" },
    { href: "/admin/coupons", label: "Coupons", icon: "%" },
    { href: "/admin/support", label: "Support", icon: "✉" },
    { href: "/admin/notifications", label: "Notifications", icon: "◉" },
    { href: "/admin/sellers", label: "Suppliers", icon: "♧" },
    { href: "/admin/seller-products", label: "Supplier mapping", icon: "⇄" },
    { href: "/admin/shipping/pickup-addresses", label: "Pickup addresses", icon: "⌖" },
    { href: "/admin/store-settings", label: "Delivery & policies", icon: "⚙" },
  ]},
  { title: "Storefront", links: [{ href: "/admin/storefront-studio", label: "Storefront Studio", icon: "✧" }, { href: "/admin/fashion-runway", label: "Fashion arrival experience", icon: "♧" }, { href: "/admin/announcement", label: "Announcement bar", icon: "✦" }, { href: "/admin/home-hero", label: "Homepage hero", icon: "▣" }] },
  { title: "Account", links: [{ href: "/admin/profile", label: "Admin profile", icon: "◎" }, { href: "/admin/staff", label: "Staff & permissions", icon: "⚿" }] },
];

/**
 * `staffPaths` = null for the owner (full menu). For staff, only links whose
 * path starts with an allowed prefix are shown (pages are also guarded server-side).
 */
export default function AdminSidebar({ staffPaths = null }: { staffPaths?: string[] | null }) {
  const pathname = usePathname();
  if (pathname === "/admin/login" || pathname === "/admin/two-factor") return null;
  const visibleGroups = staffPaths === null
    ? groups
    : [{ title: "Staff", links: [{ href: "/admin/staff-home", label: "Staff home", icon: "◫" }] }, ...groups
        .map((group) => ({ ...group, links: group.links.filter((link) => staffPaths.some((prefix) => link.href === prefix)) }))
        .filter((group) => group.links.length > 0)];

  return (
    <aside className="z-30 w-full shrink-0 border-b border-[#B99A68]/25 bg-[#0D0D0C] lg:sticky lg:top-0 lg:h-screen lg:w-[264px] lg:overflow-y-auto lg:border-b-0 lg:border-r">
      <div className="flex items-center justify-between gap-3 px-5 py-5 lg:block lg:px-6 lg:py-7">
        <Link href={staffPaths === null ? "/admin" : "/admin/staff-home"} className="block">
          <span className="font-display text-2xl tracking-[0.22em] text-[#F5F0E7]">JEEVA</span>
          <span className="mt-1 block text-[9px] uppercase tracking-[0.28em] text-[#B99A68]">{staffPaths === null ? "Owner administration" : "Staff console"}</span>
        </Link>
        <div className="lg:hidden"><OwnerDashboardActions /></div>
      </div>
      {staffPaths === null && <OwnerGlobalSearch />}
      <nav aria-label="Admin navigation" className="flex gap-5 overflow-x-auto px-4 pb-4 lg:block lg:space-y-7 lg:px-4 lg:pb-6">
        {visibleGroups.map((group) => (
          <div key={group.title} className="shrink-0 lg:w-full">
            <p className="mb-2 px-3 text-[9px] font-semibold uppercase tracking-[0.22em] text-[#887B67]">{group.title}</p>
            <div className="flex gap-1 lg:block">
              {group.links.map((link) => {
                const active = link.href === "/admin" ? pathname === "/admin" : pathname === link.href || pathname.startsWith(link.href + "/");
                return (
                  <Link key={link.href} href={link.href} aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-3 whitespace-nowrap rounded-sm px-3 py-2.5 text-xs transition ${active ? "bg-[#B99A68]/15 text-[#E7C990]" : "text-[#B8B0A4] hover:bg-white/5 hover:text-white"}`}>
                    <span aria-hidden="true" className="w-4 text-center text-base">{link.icon}</span>
                    {link.label}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
      <div className="hidden border-t border-[#B99A68]/15 p-4 lg:block"><OwnerDashboardActions /></div>
      <div className="hidden px-6 pb-6 text-[10px] leading-5 text-[#716B62] lg:block">JEEVA private store console<br/>All prices displayed in INR</div>
    </aside>
  );
}
