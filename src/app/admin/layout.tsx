import type { ReactNode } from "react";
import AdminSidebar from "@/components/admin/AdminSidebar";
import IdleLogout from "@/components/admin/IdleLogout";
import AdminLiveRefresh from "@/components/admin/AdminLiveRefresh";
import AdminHubNav from "@/components/admin/AdminHubNav";
import AdminCommandPalette from "@/components/admin/AdminCommandPalette";
import { getAdminSession } from "@/lib/owner-auth";
import { hasPermission, STAFF_PAGES } from "@/lib/permissions";
import { checkSchemaReady } from "@/lib/schema-health";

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
      <main className="flex min-h-screen items-center justify-center bg-[#EFEFEF] p-6 text-[#0A0A0A]">
        <div className="max-w-xl border border-amber-500/30 bg-[#FFFFFF] p-8">
          <p className="text-[10px] uppercase tracking-[0.28em] text-[#0A0A0A]">JEEVA admin</p>
          <h1 className="mt-3 font-display text-3xl">Database update required</h1>
          <p className="mt-3 text-sm text-[#5C5C5C]">The code was updated but the database has not received its new migrations yet. Your data is safe; nothing has been changed.</p>
          {process.env.NODE_ENV !== "production" && (
            <>
              <ol className="mt-5 list-decimal space-y-2 pl-5 text-sm text-[#0A0A0A]">
                <li>Stop the server: press <code>Ctrl + C</code> in its terminal.</li>
                <li>Run <code className="bg-[#F5F5F5] px-2 py-1">npx prisma migrate deploy</code> (safe: it only adds new changes, never deletes data).</li>
                <li>Run <code className="bg-[#F5F5F5] px-2 py-1">npx prisma generate</code></li>
                <li>Start again: <code className="bg-[#F5F5F5] px-2 py-1">npm run dev</code></li>
              </ol>
              <p className="mt-4 text-xs text-[#8A8A8A]">Pending: {schema.missing.join(", ")}</p>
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
  return (
    <div className="min-h-screen bg-[#EFEFEF] text-[#0A0A0A] lg:flex">
      <AdminSidebar staffPaths={staffPaths} />
      <a href="#admin-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[#0A0A0A] focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      <div id="admin-content" tabIndex={-1} className="min-w-0 flex-1 focus:outline-none"><AdminHubNav ownerView={staffPaths === null} /><AdminLiveRefresh>{children}</AdminLiveRefresh></div>
      <IdleLogout />
      {staffPaths === null && <AdminCommandPalette />}
    </div>
  );
}
