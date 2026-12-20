import type { Metadata } from "next";
import { db } from "@/lib/db";
import SellerStoreForm from "@/components/seller/SellerStoreForm";
import { NotLinked, PageHeader, panel, resolveSellerPage } from "@/lib/seller-page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Store profile · JEEVA Seller", robots: { index: false, follow: false } };

export default async function StorePage() {
  const seller = await resolveSellerPage("/seller/store");
  if (!seller) return <NotLinked />;
  const details = await db.seller.findUnique({
    where: { id: seller.id },
    select: { businessName: true, email: true, phone: true, bankAccountLast4: true, bankIfsc: true, pan: true, gstin: true, approvedAt: true },
  });
  return (
    <main className="mx-auto max-w-[1600px] px-4 py-7 text-[#F5F0E7] sm:px-6 lg:px-8">
      <div className="space-y-8">
        <PageHeader title="Store profile" description="Your store name and contact details. Bank and tax details are managed by JEEVA and are shown masked here.">
          <a href={`/sellers/${seller.id}`} target="_blank" rel="noreferrer" className="border border-[#B99A68]/40 px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-[#E7C990] transition hover:bg-[#B99A68]/15">View public store</a>
        </PageHeader>
        <SellerStoreForm initial={{ businessName: details?.businessName ?? "", email: details?.email ?? "", phone: details?.phone ?? "" }} />
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className={panel}><p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Approved on</p><p className="mt-2 font-display text-2xl">{details?.approvedAt ? new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" }).format(details.approvedAt) : "—"}</p></div>
          <div className={panel}><p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">GSTIN</p><p className="mt-2 font-display text-2xl">{details?.gstin ? `•••• ${details.gstin.slice(-4)}` : "Not added"}</p></div>
          <div className={panel}><p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">PAN</p><p className="mt-2 font-display text-2xl">{details?.pan ? `•••• ${details.pan.slice(-4)}` : "Not added"}</p></div>
          <div className={panel}><p className="text-[10px] uppercase tracking-[0.18em] text-[#B99A68]">Bank account</p><p className="mt-2 font-display text-2xl">{details?.bankAccountLast4 ? `•••• ${details.bankAccountLast4}` : "Not added"}</p></div>
        </section>
      </div>
    </main>
  );
}
