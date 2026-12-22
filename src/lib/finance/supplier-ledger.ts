import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { toPaise } from "@/lib/money";
import { heldByDisputeWhere } from "@/lib/disputes";
import {
  allocateShipping,
  isPastReturnWindow,
  proportionalReversal,
  settleLine,
  type CommissionType,
  type SettlementMode,
} from "@/lib/finance/supplier-settlement";

/**
 * Supplier ledger sign convention: positive = JEEVA owes the supplier,
 * negative = reduces what JEEVA owes. Entries are immutable; corrections are
 * new ADJUSTMENT entries. Every automatic entry has a unique idempotencyKey.
 *
 * Entry types: ACCRUAL, EXCESS_DEDUCTION, RETURN_REVERSAL, PAYOUT, ADJUSTMENT.
 */

export const OPEN_RETURN_STATUSES = ["REQUESTED", "APPROVED", "IN_TRANSIT", "RECEIVED"] as const;

export function returnWindowDays(): number {
  return Math.max(0, Math.min(30, Number(process.env.CUSTOMER_RETURN_WINDOW_DAYS || 7)));
}

const rupees = (paise: number) => new Prisma.Decimal(paise).div(100);

export type AccrualRunResult = {
  accrued: number;
  skipped: { orderNumber: string; item: string; reason: string }[];
};

/** Parcel states in which undelivered units will never be delivered. */
const FINISHED_UNDELIVERED = new Set(["RTO_DELIVERED", "RETURNED_TO_SENDER", "CANCELLED", "FAILED", "LOST", "DAMAGED"]);

const itemSelect = {
  id: true, quantity: true, unitPrice: true, titleSnapshot: true, sellerId: true, supplierAccruedAt: true,
  sellerCostPriceSnapshot: true, commissionTypeSnapshot: true, commissionValueSnapshot: true, settlementModeSnapshot: true,
  sellerOfferDiscount: true, sellerShippingWaiver: true,
  seller: { select: { id: true, settlementMode: true, commissionType: true, commissionValue: true } },
  returns: { select: { id: true, status: true, quantity: true } },
  shipmentItems: { select: { quantity: true, shipment: { select: { status: true, deliveredAt: true } } } },
  order: {
    select: {
      id: true, orderNumber: true, status: true, shippingTotal: true,
      items: { select: { id: true, unitPrice: true, quantity: true } },
      refunds: { where: { status: { in: ["PENDING", "PROCESSED"] } }, select: { returnRequestId: true } },
    },
  },
} satisfies Prisma.OrderItemSelect;

type AccrualItem = Prisma.OrderItemGetPayload<{ select: typeof itemSelect }>;

type Evaluation =
  | { kind: "wait" }
  | { kind: "skip"; reason: string }
  | { kind: "accrue"; netQty: number; mode: SettlementMode; payablePaise: number; excessPaise: number; description: string };

/** Decide what (if anything) to accrue for one item. Pure apart from its input. */
function evaluateItem(item: AccrualItem, windowDays: number, now: Date): Evaluation {
  const seller = item.seller;
  if (!seller) return { kind: "skip", reason: "Supplier record missing" };
  const mode = (item.settlementModeSnapshot ?? seller.settlementMode) as SettlementMode | null;
  if (!mode) return { kind: "skip", reason: "Supplier has no settlement policy" };
  if (item.sellerCostPriceSnapshot === null) return { kind: "skip", reason: "Supplier cost was not recorded on the order" };
  if (["REFUNDED", "RETURNED", "RETURN_REQUESTED", "CANCELLED"].includes(item.order.status)) {
    return { kind: "skip", reason: `Order is ${item.order.status.toLowerCase().replaceAll("_", " ")}; settle manually` };
  }
  // A refund not tied to a return (goodwill / partial cancellation) needs an owner decision.
  if (item.order.refunds.some((refund) => !refund.returnRequestId)) {
    return { kind: "skip", reason: "Order has a refund without a return; settle with a manual adjustment" };
  }
  if (item.returns.some((r) => (OPEN_RETURN_STATUSES as readonly string[]).includes(r.status))) return { kind: "wait" };

  // Units are payable only once delivered; undelivered units in finished parcels are never paid.
  const delivered = item.shipmentItems.filter((link) => link.shipment.status === "DELIVERED");
  const deliveredQty = Math.min(item.quantity, delivered.reduce((sum, link) => sum + link.quantity, 0));
  const pendingQty = item.shipmentItems
    .filter((link) => link.shipment.status !== "DELIVERED" && !FINISHED_UNDELIVERED.has(link.shipment.status))
    .reduce((sum, link) => sum + link.quantity, 0);
  if (pendingQty > 0 || deliveredQty === 0) return { kind: "wait" };
  const lastDelivery = delivered.reduce<Date | null>((max, link) => {
    const at = link.shipment.deliveredAt;
    return at && (!max || at > max) ? at : max;
  }, null);
  if (!lastDelivery || !isPastReturnWindow(lastDelivery, windowDays, now)) return { kind: "wait" };

  const returnedQty = item.returns.filter((r) => r.status === "COMPLETED").reduce((sum, r) => sum + r.quantity, 0);
  const netQty = Math.max(0, deliveredQty - returnedQty);

  const lines = item.order.items.map((line) => toPaise(line.unitPrice) * line.quantity);
  const shares = allocateShipping(lines, toPaise(item.order.shippingTotal));
  const fullShare = shares[item.order.items.findIndex((line) => line.id === item.id)] ?? 0;
  const commissionType = (item.commissionTypeSnapshot ?? seller.commissionType) as CommissionType | null;
  const commissionValue = item.commissionValueSnapshot ?? seller.commissionValue;

  if (netQty === 0) {
    return { kind: "accrue", netQty: 0, mode, payablePaise: 0, excessPaise: 0, description: `${item.titleSnapshot}: nothing payable (not delivered or fully returned)` };
  }
  const breakdown = settleLine(mode, {
    quantity: netQty,
    unitPricePaise: toPaise(item.unitPrice),
    costPaise: toPaise(item.sellerCostPriceSnapshot),
    commissionType,
    commissionValue: commissionValue === null ? null : Number(commissionValue),
    shippingSharePaise: Math.round((fullShare * netQty) / item.quantity),
    // Seller-funded offer amounts, for the units actually kept.
    sellerFundedPaise: Math.round(((toPaise(item.sellerOfferDiscount) + toPaise(item.sellerShippingWaiver)) * netQty) / item.quantity),
  });
  const offerDetail = breakdown.sellerFundedPaise ? ` − seller offer ₹${(breakdown.sellerFundedPaise / 100).toFixed(2)}` : "";
  const detail = mode === "FULL_ACTUAL_COST"
    ? `full cost${offerDetail}`
    : `cost ₹${(breakdown.costTotalPaise / 100).toFixed(2)} − commission ₹${(breakdown.commissionPaise / 100).toFixed(2)} − shipping ₹${(breakdown.shippingDeductionPaise / 100).toFixed(2)}${offerDetail}`;
  return { kind: "accrue", netQty, mode, payablePaise: breakdown.payablePaise, excessPaise: breakdown.excessDeductionPaise, description: `${item.titleSnapshot} × ${netQty} · ${detail}` };
}

/**
 * Accrue supplier payables for delivered items whose return window has
 * passed with no open return. Idempotent; accrued items are marked
 * (OrderItem.supplierAccruedAt) so they are never re-scanned. Items needing
 * an owner decision are reported, oldest first, and do not block newer ones.
 */
export async function runSupplierAccruals(now = new Date(), limit = 500): Promise<AccrualRunResult> {
  const windowDays = returnWindowDays();
  const latestEligibleDelivery = new Date(now.getTime() - windowDays * 86400000);
  const result: AccrualRunResult = { accrued: 0, skipped: [] };
  let cursor: string | undefined;

  for (let scanned = 0; scanned < limit; ) {
    const items = await db.orderItem.findMany({
      where: {
        sellerId: { not: null },
        supplierAccruedAt: null,
        order: { isDemo: false },
        shipmentItems: { some: { shipment: { status: "DELIVERED", deliveredAt: { lte: latestEligibleDelivery } } } },
      },
      select: itemSelect,
      orderBy: { id: "asc" },
      take: Math.min(100, limit - scanned),
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    if (items.length === 0) break;
    scanned += items.length;
    cursor = items[items.length - 1]!.id;

    for (const candidate of items) {
      try {
        // Re-read and lock the item inside the transaction so a concurrent return
        // completion cannot slip between the check and the ledger write.
        const outcome = await db.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT 1 FROM "OrderItem" WHERE "id" = ${candidate.id} FOR UPDATE`;
          const item = await tx.orderItem.findUnique({ where: { id: candidate.id }, select: itemSelect });
          if (!item || item.supplierAccruedAt) return null;
          // An open buyer dispute keeps the seller's payable on hold until JEEVA decides it.
          const disputed = await tx.dispute.count({ where: heldByDisputeWhere({ id: item.id, orderId: item.order.id, sellerId: item.seller?.id ?? null }) });
          if (disputed > 0) return { kind: "wait" as const };
          const evaluation = evaluateItem(item, windowDays, now);
          if (evaluation.kind !== "accrue") return evaluation;
          await tx.sellerLedgerEntry.create({
            data: {
              sellerId: item.seller!.id,
              orderId: item.order.id,
              orderItemId: item.id,
              entryType: "ACCRUAL",
              amount: rupees(evaluation.payablePaise),
              quantity: evaluation.netQty,
              settlementModeSnapshot: evaluation.mode,
              description: evaluation.description.slice(0, 500),
              reference: `${item.order.orderNumber} · ${evaluation.mode}`,
              idempotencyKey: `accrual:${item.id}`,
            },
          });
          if (evaluation.excessPaise > 0) {
            await tx.sellerLedgerEntry.create({
              data: {
                sellerId: item.seller!.id,
                orderId: item.order.id,
                orderItemId: item.id,
                entryType: "EXCESS_DEDUCTION",
                amount: rupees(-evaluation.excessPaise),
                quantity: evaluation.netQty,
                description: `Deductions exceeded supplier cost for ${item.titleSnapshot}; carried as a debit`.slice(0, 500),
                reference: item.order.orderNumber,
                idempotencyKey: `excess:${item.id}`,
              },
            });
          }
          await tx.orderItem.update({ where: { id: item.id }, data: { supplierAccruedAt: now } });
          return evaluation;
        });
        if (outcome?.kind === "accrue") result.accrued += 1;
        else if (outcome?.kind === "skip") result.skipped.push({ orderNumber: candidate.order.orderNumber, item: candidate.titleSnapshot, reason: outcome.reason });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2002" || error.code === "P2034")) continue; // Concurrent run.
        if (error instanceof Error && error.message.startsWith("INVALID_")) {
          result.skipped.push({ orderNumber: candidate.order.orderNumber, item: candidate.titleSnapshot, reason: error.message });
          continue;
        }
        throw error;
      }
    }
  }
  return result;
}

/**
 * Reverse an already-accrued payable when a return is completed after the
 * accrual. Uses the quantity stored on the accrual as the base, and caps the
 * cumulative reversal at the accrual (the last unit takes the remainder).
 * Also reverses the matching share of any EXCESS_DEDUCTION debit.
 * Idempotent per return. Caller must hold the OrderItem row lock.
 */
export async function reverseAccrualForReturn(
  tx: Prisma.TransactionClient,
  input: { returnId: string; orderItemId: string; returnedQty: number },
): Promise<boolean> {
  await tx.$queryRaw`SELECT 1 FROM "OrderItem" WHERE "id" = ${input.orderItemId} FOR UPDATE`;
  const entries = await tx.sellerLedgerEntry.findMany({
    where: { orderItemId: input.orderItemId, entryType: { in: ["ACCRUAL", "EXCESS_DEDUCTION", "RETURN_REVERSAL", "EXCESS_REVERSAL"] } },
    select: { sellerId: true, orderId: true, entryType: true, amount: true, quantity: true, idempotencyKey: true },
  });
  const accrual = entries.find((e) => e.entryType === "ACCRUAL");
  if (!accrual) return false; // Not accrued yet: the accrual will net out this return.
  if (entries.some((e) => e.idempotencyKey === `return-reversal:${input.returnId}`)) return false;
  const accruedQty = accrual.quantity ?? 0;
  if (accruedQty <= 0) return false;

  const reversedQty = entries.filter((e) => e.entryType === "RETURN_REVERSAL").reduce((sum, e) => sum + (e.quantity ?? 0), 0);
  const qty = Math.min(input.returnedQty, accruedQty - reversedQty);
  if (qty <= 0) return false;
  const lastUnits = reversedQty + qty === accruedQty;

  const reverseOf = (entryType: "ACCRUAL" | "EXCESS_DEDUCTION", reversalType: string) => {
    const base = entries.find((e) => e.entryType === entryType);
    if (!base) return 0;
    const basePaise = Math.abs(toPaise(base.amount));
    const already = entries.filter((e) => e.entryType === reversalType).reduce((sum, e) => sum + Math.abs(toPaise(e.amount)), 0);
    return lastUnits ? basePaise - already : Math.min(basePaise - already, proportionalReversal(basePaise, accruedQty, qty));
  };
  const payableReversal = reverseOf("ACCRUAL", "RETURN_REVERSAL");
  const excessReversal = reverseOf("EXCESS_DEDUCTION", "EXCESS_REVERSAL");

  const item = await tx.orderItem.findUnique({ where: { id: input.orderItemId }, select: { titleSnapshot: true } });
  const title = item?.titleSnapshot ?? "item";
  try {
    await tx.sellerLedgerEntry.create({
      data: {
        sellerId: accrual.sellerId, orderId: accrual.orderId, orderItemId: input.orderItemId,
        entryType: "RETURN_REVERSAL", amount: rupees(-payableReversal), quantity: qty,
        description: `Return of ${qty} × ${title} after payable was recorded`.slice(0, 500),
        reference: input.returnId, idempotencyKey: `return-reversal:${input.returnId}`,
      },
    });
    if (excessReversal > 0) {
      await tx.sellerLedgerEntry.create({
        data: {
          sellerId: accrual.sellerId, orderId: accrual.orderId, orderItemId: input.orderItemId,
          entryType: "EXCESS_REVERSAL", amount: rupees(excessReversal), quantity: qty,
          description: `Excess deduction released for returned ${qty} × ${title}`.slice(0, 500),
          reference: input.returnId, idempotencyKey: `excess-reversal:${input.returnId}`,
        },
      });
    }
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  }
}

/** Ledger balance per supplier (paise) and the amount already committed to open payouts. */
export async function supplierBalances() {
  const [sums, open] = await Promise.all([
    db.sellerLedgerEntry.groupBy({ by: ["sellerId"], _sum: { amount: true }, _count: { _all: true } }),
    db.sellerPayout.groupBy({ by: ["sellerId"], where: { status: { in: ["DRAFT", "APPROVED", "PROCESSING"] } }, _sum: { amount: true } }),
  ]);
  const map = new Map<string, { balancePaise: number; openPayoutPaise: number; entries: number }>();
  for (const row of sums) map.set(row.sellerId, { balancePaise: toPaise(row._sum.amount ?? 0), openPayoutPaise: 0, entries: row._count._all });
  for (const row of open) {
    const current = map.get(row.sellerId) ?? { balancePaise: 0, openPayoutPaise: 0, entries: 0 };
    current.openPayoutPaise = toPaise(row._sum.amount ?? 0);
    map.set(row.sellerId, current);
  }
  return map;
}
