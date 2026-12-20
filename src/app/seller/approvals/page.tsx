import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { NotLinked, PageHeader, dayLabel, label, panel, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Product approval · JEEVA Seller", robots: { index: false, follow: false } };

// Sellers see their own products' review state. Only JEEVA admins can approve, so no approve action exists here.
export default async function ApprovalsPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  const seller = await resolveSellerPage("/seller/approvals");
  if (!seller) return <NotLinked />;
  const { state } = await searchParams;
  const products = await db.product.findMany({
    where: { sellerId: seller.id },
    orderBy: { updatedAt: "desc" },
    take: 200,
    select: { id: true, title: true, status: true, reviewNote: true, createdAt: true, updatedAt: true },
  });
  const groups = {
    pending: products.filter((p) => p.status === "PENDING_APPROVAL"),
    approved: products.filter((p) => p.status === "ACTIVE"),
    changes: products.filter((p) => p.status === "DRAFT" && p.reviewNote),
    archived: products.filter((p) => p.status === "ARCHIVED"),
  };
  const tabs = [
    { key: "all", label: "All", rows: products },
    { key: "pending", label: "Pending approval", rows: groups.pending },
    { key: "approved", label: "Approved", rows: groups.approved },
    { key: "changes", label: "Changes requested", rows: groups.changes },
    { key: "archived", label: "Archived", rows: groups.archived },
  ];
  const active = tabs.find((t) => t.key === state) ?? tabs[0]!;

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Product approval" description="See where each of your products stands with JEEVA. Read the review comment on any product that needs changes, then edit and resubmit it from Products." />
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className={panel}><p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Pending approval</p><p className="mt-2 font-display text-2xl">{groups.pending.length}</p></div>
          <div className={panel}><p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Approved</p><p className="mt-2 font-display text-2xl">{groups.approved.length}</p></div>
          <div className={panel}><p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Changes requested</p><p className="mt-2 font-display text-2xl">{groups.changes.length}</p></div>
          <div className={panel}><p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Archived</p><p className="mt-2 font-display text-2xl">{groups.archived.length}</p></div>
        </section>
        <nav aria-label="Approval state" className="flex flex-wrap gap-2">
          {tabs.map((t) => (
            <Link key={t.key} href={t.key === "all" ? "/seller/approvals" : `/seller/approvals?state=${t.key}`} aria-current={t.key === active.key ? "page" : undefined} className={`border px-3 py-1.5 text-xs transition ${t.key === active.key ? "border-[#E7C990] bg-[#B99A68]/15 text-[#E7C990]" : "border-white/15 text-[#A7A198] hover:border-[#B99A68]/50"}`}>
              {t.label} <span className="ml-1 text-[#B99A68]">{t.rows.length}</span>
            </Link>
          ))}
        </nav>
        <section className={panel}>
          {active.rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="text-[9px] uppercase tracking-wider text-[#B99A68]"><tr><th className="pb-3 pr-4">Product</th><th className="pb-3 pr-4">Status</th><th className="pb-3 pr-4">Submitted</th><th className="pb-3 pr-4">Last updated</th><th className="pb-3">JEEVA comment</th></tr></thead>
                <tbody>
                  {active.rows.map((p) => (
                    <tr key={p.id} className="border-t border-white/10 align-top transition hover:bg-white/[0.03]">
                      <td className="py-3 pr-4 text-[#E7DCCB]">{p.title}</td>
                      <td className="py-3 pr-4 text-[#A7A198]">{p.status === "DRAFT" && p.reviewNote ? "Changes requested" : label(p.status)}</td>
                      <td className="py-3 pr-4 text-[#A7A198]">{dayLabel(p.createdAt)}</td>
                      <td className="py-3 pr-4 text-[#A7A198]">{dayLabel(p.updatedAt)}</td>
                      <td className="py-3 text-[#C9A46B]">{p.reviewNote ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="py-8 text-center text-sm text-[#777168]">No products in this state.</p>}
        </section>
      </div>
    </main>
  );
}
