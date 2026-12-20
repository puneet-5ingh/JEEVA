import type { Metadata } from "next";
import { db } from "@/lib/db";
import SellerTeamClient from "@/components/seller/SellerTeamClient";
import { NotLinked, PageHeader, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Team · JEEVA Seller", robots: { index: false, follow: false } };

// Only the store owner manages the team. Portal access for invited members is not enabled yet.
export default async function TeamPage() {
  const seller = await resolveSellerPage("/seller/team");
  if (!seller) return <NotLinked />;

  const members = await db.teamMember.findMany({
    where: { sellerId: seller.id, status: { not: "REMOVED" } },
    orderBy: { invitedAt: "desc" },
    take: 200,
    select: { id: true, role: true, status: true, user: { select: { name: true, email: true } } },
  });

  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Team members" description="Invite people who already have a JEEVA account. Invites are recorded here; they do not open portal access yet." />
        <SellerTeamClient members={members.map((m) => ({ id: m.id, role: m.role, status: m.status, name: m.user.name ?? "", email: m.user.email }))} />
      </div>
    </main>
  );
}
