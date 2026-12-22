import { db } from "@/lib/db";
import type { RecItem, RecOrder, RecRemittance } from "@/lib/reconciliation/rules";

const DAY_MS = 86_400_000;
const money = (value: { toString(): string } | null | undefined) => Number(value?.toString() ?? 0);

/** Loads the rows the reconciliation rules need. Orders from the last 90 days, remittances from 180. */
export async function loadReconciliationInput(now: Date): Promise<{ orders: RecOrder[]; remittances: RecRemittance[] }> {
  const rows = await db.order.findMany({
    where: { isDemo: false, placedAt: { gte: new Date(now.getTime() - 90 * DAY_MS) } },
    select: {
      id: true, orderNumber: true, status: true,
      payments: { select: { status: true, amount: true, updatedAt: true, capturedAt: true, refunds: { select: { status: true, amount: true, createdAt: true } } } },
      shipments: { select: { status: true, lastSyncedAt: true, trackingNumber: true, providerOrderId: true, bookingState: true, codRemittanceLine: { select: { id: true } } } },
      items: { select: { id: true, supplierAccruedAt: true, returns: { select: { status: true } } } },
    },
    orderBy: { placedAt: "desc" },
    take: 2000,
  });

  const itemIds = rows.flatMap((o) => o.items.map((i) => i.id));
  const ledger = itemIds.length === 0 ? [] : await db.sellerLedgerEntry.groupBy({
    by: ["orderItemId", "entryType"],
    where: { orderItemId: { in: itemIds } },
    _count: { _all: true },
  });
  const counts = new Map<string, { accrual: number; reversal: number }>();
  for (const row of ledger) {
    if (!row.orderItemId) continue;
    const c = counts.get(row.orderItemId) ?? { accrual: 0, reversal: 0 };
    if (row.entryType === "ACCRUAL") c.accrual += row._count._all;
    if (row.entryType === "RETURN_REVERSAL" || row.entryType === "EXCESS_REVERSAL") c.reversal += row._count._all;
    counts.set(row.orderItemId, c);
  }

  const orders: RecOrder[] = rows.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    payments: o.payments.map((p) => ({
      status: p.status,
      amount: money(p.amount),
      updatedAt: p.updatedAt,
      capturedAt: p.capturedAt,
      refunds: p.refunds.map((r) => ({ status: r.status, amount: money(r.amount), createdAt: r.createdAt })),
    })),
    shipments: o.shipments.map((s) => ({ status: s.status, lastSyncedAt: s.lastSyncedAt, hasRemittanceLine: Boolean(s.codRemittanceLine), booked: Boolean(s.trackingNumber || s.providerOrderId) && s.bookingState !== "CANCELLED" })),
    items: o.items.map((i): RecItem => {
      const c = counts.get(i.id) ?? { accrual: 0, reversal: 0 };
      return {
        supplierAccruedAt: i.supplierAccruedAt,
        accrualCount: c.accrual,
        reversalCount: c.reversal,
        returnStatuses: i.returns.map((r) => r.status),
      };
    }),
  }));

  const remittanceRows = await db.codRemittance.findMany({
    where: { remittedAt: { gte: new Date(now.getTime() - 180 * DAY_MS) } },
    select: { id: true, reference: true, collectedTotal: true, deductionTotal: true, netAmount: true, lines: { select: { collectedAmount: true, deduction: true } } },
    orderBy: { remittedAt: "desc" },
    take: 500,
  });
  const remittances: RecRemittance[] = remittanceRows.map((r) => ({
    id: r.id,
    reference: r.reference,
    collectedTotal: money(r.collectedTotal),
    deductionTotal: money(r.deductionTotal),
    netAmount: money(r.netAmount),
    lines: r.lines.map((l) => ({ collectedAmount: money(l.collectedAmount), deduction: money(l.deduction) })),
  }));

  return { orders, remittances };
}
