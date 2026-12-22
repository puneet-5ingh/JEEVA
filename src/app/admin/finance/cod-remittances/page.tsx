import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { toPaise } from "@/lib/money";
import { getOwnerSession } from "@/lib/owner-auth";
import { listUnremittedCodParcels } from "@/lib/finance/cod-remittance-service";
import CodRemittanceClient from "@/components/admin/CodRemittanceClient";

export const metadata = { title: "COD remittances" };

export const dynamic = "force-dynamic";

export default async function CodRemittancesPage() {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Ffinance%2Fcod-remittances");
  const [parcels, history] = await Promise.all([
    listUnremittedCodParcels(),
    db.codRemittance.findMany({ orderBy: { remittedAt: "desc" }, take: 50, include: { _count: { select: { lines: true } } } }),
  ]);
  return (
    <CodRemittanceClient
      parcels={parcels}
      history={history.map((h) => ({
        id: h.id,
        reference: h.reference,
        remittedAt: h.remittedAt.toISOString(),
        collected: toPaise(h.collectedTotal),
        deductions: toPaise(h.deductionTotal),
        net: toPaise(h.netAmount),
        parcels: h._count.lines,
        evidenceNote: h.evidenceNote,
      }))}
    />
  );
}
