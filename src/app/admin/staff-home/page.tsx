import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/owner-auth";
import { hasPermission, PERMISSIONS, STAFF_PAGES } from "@/lib/permissions";
import ChangePasswordForm from "@/components/admin/ChangePasswordForm";

export const metadata = { title: "Staff home" };

export const dynamic = "force-dynamic";

const LABELS: Record<string, string> = {
  "/admin/orders": "Orders",
  "/admin/shipping": "Shipping",
  "/admin/returns": "Returns",
  "/admin/inventory": "Inventory",
  "/admin/support": "Support",
};

/** Landing page for staff: shows only the areas their role allows. */
export default async function StaffHomePage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const actor = await getAdminSession();
  if (!actor) redirect("/admin/login?next=%2Fadmin%2Fstaff-home");
  if (actor.isOwner) redirect("/admin");
  const { denied } = await searchParams;
  const pages = STAFF_PAGES.filter((page) => hasPermission(actor.role, actor.permissions, page.permission));
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-5 text-[#F5F0E7] sm:p-8">
      <header>
        <p className="text-xs uppercase tracking-[.2em] text-[#B99A68]">JEEVA staff</p>
        <h1 className="mt-2 font-display text-4xl">Welcome{actor.name ? `, ${actor.name}` : ""}</h1>
        <p className="mt-2 text-sm text-[#A7A198]">You can open the areas below. Finance, suppliers and settings are owner-only.</p>
      </header>
      {denied && <p role="alert" className="border border-amber-400/30 bg-amber-950/30 px-4 py-3 text-sm text-amber-200">You don&apos;t have access to that page. Ask the owner if you need it.</p>}
      <section className="grid gap-3 sm:grid-cols-2">
        {pages.map((page) => (
          <Link key={page.prefix} href={page.prefix} className="border border-[#B99A68]/25 bg-[#111] p-5 transition hover:border-[#B99A68]">
            <p className="font-display text-2xl">{LABELS[page.prefix] ?? page.prefix}</p>
            <p className="mt-2 text-xs text-[#A7A198]">{PERMISSIONS[page.permission]}</p>
          </Link>
        ))}
        {pages.length === 0 && <p className="text-sm text-[#888]">No areas are assigned to your role yet.</p>}
      </section>
      <ChangePasswordForm />
      <section className="border border-white/10 bg-[#111] p-5 text-xs text-[#A7A198]">
        <p className="uppercase tracking-wider text-[#B99A68]">Your permissions</p>
        <ul className="mt-2 space-y-1">{actor.permissions.filter((p) => p in PERMISSIONS).map((p) => <li key={p}>{PERMISSIONS[p as keyof typeof PERMISSIONS]}</li>)}</ul>
      </section>
    </main>
  );
}
