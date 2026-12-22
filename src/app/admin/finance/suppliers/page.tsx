import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { toPaise } from "@/lib/money";
import { getOwnerSession } from "@/lib/owner-auth";
import { returnWindowDays, supplierBalances } from "@/lib/finance/supplier-ledger";
import SupplierSettlementsClient from "@/components/admin/SupplierSettlementsClient";

export const metadata = { title: "Supplier settlements" };

export const dynamic = "force-dynamic";

export default async function SupplierSettlementsPage() {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Ffinance%2Fsuppliers");
  const [sellers, balances, payouts, entries] = await Promise.all([
    db.seller.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, businessName: true, settlementMode: true } }),
    supplierBalances(),
    db.sellerPayout.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { seller: { select: { name: true, businessName: true } } } }),
    db.sellerLedgerEntry.findMany({ orderBy: { createdAt: "desc" }, take: 100, include: { seller: { select: { name: true, businessName: true } } } }),
  ]);
  return (
    <SupplierSettlementsClient
      windowDays={returnWindowDays()}
      suppliers={sellers.map((s) => {
        const b = balances.get(s.id);
        return { id: s.id, name: s.businessName || s.name, settlementMode: s.settlementMode, balancePaise: b?.balancePaise ?? 0, openPayoutPaise: b?.openPayoutPaise ?? 0, entries: b?.entries ?? 0 };
      })}
      payouts={payouts.map((p) => ({
        id: p.id, sellerId: p.sellerId, supplier: p.seller.businessName || p.seller.name, amountPaise: toPaise(p.amount),
        status: p.status, reference: p.reference, note: p.note, createdAt: p.createdAt.toISOString(), paidAt: p.paidAt?.toISOString() ?? null,
      }))}
      entries={entries.map((e) => ({
        id: e.id, supplier: e.seller.businessName || e.seller.name, entryType: e.entryType, amountPaise: toPaise(e.amount),
        description: e.description, reference: e.reference, createdAt: e.createdAt.toISOString(), orderId: e.orderId,
      }))}
    />
  );
}
