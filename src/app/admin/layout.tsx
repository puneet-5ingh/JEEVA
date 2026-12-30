import type { ReactNode } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import IdleLogout from "@/components/admin/IdleLogout";
import AdminLiveRefresh from "@/components/admin/AdminLiveRefresh";
import AdminHubNav from "@/components/admin/AdminHubNav";
import AdminCommandPalette from "@/components/admin/AdminCommandPalette";
import { getAdminSession } from "@/lib/owner-auth";
import { hasPermission, STAFF_PAGES } from "@/lib/permissions";
import { checkSchemaReady } from "@/lib/schema-health";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata = {
  title: { template: "%s · JEEVA Admin", default: "Dashboard · JEEVA Admin" },
  robots: { index: false, follow: false, nocache: true },
};

export default async function AdminLayout({ children }: { children: ReactNode }) {
  // A database behind the code crashes every admin page with a Prisma error.
  // Show the exact fix instead.
  const schema = await checkSchemaReady();
  if (!schema.ok) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#090909] p-6 text-[#F5F0E7]">
        <div className="max-w-xl border border-warn/30 bg-[#111110] p-8">
          <p className="text-[10px] uppercase tracking-[0.28em] text-[#B99A68]">JEEVA admin</p>
          <h1 className="mt-3 font-display text-3xl">Database update required</h1>
          <p className="mt-3 text-sm text-[#A7A198]">The code was updated but the database has not received its new migrations yet. Your data is safe; nothing has been changed.</p>
          {process.env.NODE_ENV !== "production" && (
            <>
              <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-[#E8D8BD]">
                <li>Stop the server: press <code>Ctrl + C</code> in its terminal.</li>
                <li>Run <code className="bg-black px-2 py-1">npx prisma migrate deploy</code> (safe: it only adds new changes, never deletes data).</li>
                <li>Run <code className="bg-black px-2 py-1">npx prisma generate</code></li>
                <li>Start again: <code className="bg-black px-2 py-1">npm run dev</code></li>
              </ol>
              <p className="mt-4 text-xs text-[#777168]">Pending: {schema.missing.join(", ")}</p>
            </>
          )}
        </div>
      </main>
    );
  }
  const actor = await getAdminSession();
  // Nobody signed in as admin (for example the login page) gets no admin menu or admin chrome.
  if (!actor) return <>{children}</>;
  // Owner (or signed-out, e.g. login page): full menu. Staff: only permitted areas.
  const staffPaths = actor && !actor.isOwner
    ? STAFF_PAGES.filter((page) => hasPermission(actor.role, actor.permissions, page.permission)).map((page) => page.prefix)
    : null;
  // Waiting work shown as a count next to its menu link.
  const [pendingListings, pendingApplications] = await Promise.all([
    db.product.count({ where: { status: "PENDING_APPROVAL", deletedAt: null } }).catch(() => 0),
    db.sellerApplication.count({ where: { status: "PENDING" } }).catch(() => 0),
  ]);
  const badges = { "/admin/seller-approvals": pendingListings, "/admin/seller-applications": pendingApplications };
  return (
    <div className="min-h-screen bg-[#090909] text-[#F5F0E7] lg:flex">
      <AdminSidebar staffPaths={staffPaths} badges={badges} />
      <a href="#admin-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[#E7C990] focus:px-4 focus:py-2 focus:text-black">Skip to content</a>
      <div id="admin-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none"><AdminHubNav ownerView={staffPaths === null} /><AdminLiveRefresh>{children}</AdminLiveRefresh></div>
      <IdleLogout />
      {staffPaths === null && <AdminCommandPalette />}
    </div>
  );
}
