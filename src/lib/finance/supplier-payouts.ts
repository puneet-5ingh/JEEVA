import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { toPaise } from "@/lib/money";

const rupees = (paise: number) => new Prisma.Decimal(paise).div(100);

class PayoutError extends Error {}
export { PayoutError };

/** Ledger balance minus amounts already committed to open (unpaid) payouts. */
async function availablePaise(tx: Prisma.TransactionClient, sellerId: string, excludePayoutId?: string): Promise<number> {
  const [ledger, open] = await Promise.all([
    tx.sellerLedgerEntry.aggregate({ where: { sellerId }, _sum: { amount: true } }),
    tx.sellerPayout.aggregate({
      where: { sellerId, status: { in: ["DRAFT", "APPROVED", "PROCESSING"] }, ...(excludePayoutId ? { NOT: { id: excludePayoutId } } : {}) },
      _sum: { amount: true },
    }),
  ]);
  return toPaise(ledger._sum.amount ?? 0) - toPaise(open._sum.amount ?? 0);
}

/** Create a DRAFT payout for up to the supplier's available balance. */
export async function createPayoutDraft(input: { sellerId: string; amountPaise: number; note?: string; actorId: string }) {
  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0) throw new PayoutError("Enter a payout amount greater than zero.");
  return db.$transaction(async (tx) => {
    const seller = await tx.seller.findUnique({ where: { id: input.sellerId }, select: { id: true, status: true, settlementMode: true } });
    if (!seller) throw new PayoutError("Supplier not found.");
    if (!seller.settlementMode) throw new PayoutError("Set this supplier's settlement policy before creating payouts.");
    const available = await availablePaise(tx, seller.id);
    if (input.amountPaise > available) {
      throw new PayoutError(`Amount exceeds the available balance of ₹${(Math.max(0, available) / 100).toFixed(2)} (ledger minus open payouts).`);
    }
    const payout = await tx.sellerPayout.create({
      data: { sellerId: seller.id, amount: rupees(input.amountPaise), status: "DRAFT", note: input.note?.slice(0, 300) || null, createdBy: input.actorId },
    });
    await tx.auditLog.create({ data: { actorId: input.actorId, action: "SUPPLIER_PAYOUT_DRAFTED", entity: "SellerPayout", entityId: payout.id, after: { sellerId: seller.id, amountPaise: input.amountPaise } } });
    return payout;
  }, { isolationLevel: "Serializable" });
}

/**
 * Advance a payout. Only DRAFT→APPROVED, DRAFT/APPROVED→cancelled (FAILED with note),
 * and APPROVED→PAID (requires bank/UPI reference). The ledger debit is written
 * exactly once, when the payout is marked PAID.
 */
export async function transitionPayout(input: {
  payoutId: string;
  action: "approve" | "pay" | "cancel";
  reference?: string;
  paidOn?: Date;
  note?: string;
  actorId: string;
}) {
  return db.$transaction(async (tx) => {
    const payout = await tx.sellerPayout.findUnique({ where: { id: input.payoutId } });
    if (!payout) throw new PayoutError("Payout not found.");
    const from = payout.status;

    if (input.action === "approve") {
      if (from !== "DRAFT") throw new PayoutError("Only draft payouts can be approved.");
      // Re-check the balance at approval: entries may have been reversed since drafting.
      if (toPaise(payout.amount) > (await availablePaise(tx, payout.sellerId, payout.id))) {
        throw new PayoutError("The supplier's balance is now lower than this payout. Cancel it and create a new draft.");
      }
      const changed = await tx.sellerPayout.updateMany({ where: { id: payout.id, status: "DRAFT" }, data: { status: "APPROVED", approvedAt: new Date() } });
      if (changed.count !== 1) throw new PayoutError("Payout changed. Refresh.");
    } else if (input.action === "pay") {
      if (from !== "APPROVED") throw new PayoutError("Approve the payout before marking it paid.");
      const reference = input.reference?.trim();
      if (!reference || reference.length < 4) throw new PayoutError("Enter the bank UTR / UPI reference of the actual transfer.");
      const paidAt = input.paidOn ?? new Date();
      if (paidAt.getTime() > Date.now() + 86400000) throw new PayoutError("Payment date cannot be in the future.");
      const changed = await tx.sellerPayout.updateMany({
        where: { id: payout.id, status: "APPROVED" },
        data: { status: "PAID", paidAt, reference, note: input.note?.slice(0, 300) || payout.note },
      });
      if (changed.count !== 1) throw new PayoutError("Payout changed. Refresh.");
      // The transfer already happened, so record it even if reversals since approval
      // make the balance negative, but tell the owner (amount becomes recoverable).
      const balanceAfter = (await availablePaise(tx, payout.sellerId, payout.id)) - toPaise(payout.amount);
      if (balanceAfter < 0) {
        await tx.notification.create({
          data: {
            audience: "OWNER", channel: "IN_APP", type: "SUPPLIER_OVERPAID",
            title: "Supplier balance is negative after payout",
            body: `Payout ${reference} leaves this supplier ₹${(-balanceAfter / 100).toFixed(2)} overpaid (returns reversed after approval). Recover it from the next payout.`,
            dedupeKey: `supplier-overpaid-${payout.id}`,
          },
        });
      }
      await tx.sellerLedgerEntry.create({
        data: {
          sellerId: payout.sellerId,
          entryType: "PAYOUT",
          amount: payout.amount.neg(),
          description: `Payout paid · ref ${reference}`.slice(0, 500),
          reference,
          idempotencyKey: `payout:${payout.id}`,
        },
      });
    } else {
      if (from !== "DRAFT" && from !== "APPROVED") throw new PayoutError("Only unpaid payouts can be cancelled.");
      const note = input.note?.trim();
      if (!note || note.length < 3) throw new PayoutError("Add a reason for cancelling.");
      const changed = await tx.sellerPayout.updateMany({ where: { id: payout.id, status: from }, data: { status: "FAILED", note: `Cancelled: ${note}`.slice(0, 300) } });
      if (changed.count !== 1) throw new PayoutError("Payout changed. Refresh.");
    }

    await tx.auditLog.create({
      data: {
        actorId: input.actorId,
        action: `SUPPLIER_PAYOUT_${input.action.toUpperCase()}`,
        entity: "SellerPayout",
        entityId: payout.id,
        before: { status: from },
        after: { action: input.action, reference: input.reference ?? null, note: input.note ?? null },
      },
    });
    return { id: payout.id, status: input.action === "approve" ? "APPROVED" : input.action === "pay" ? "PAID" : "FAILED" };
  }, { isolationLevel: "Serializable" });
}

/** Manual correction entry (positive = JEEVA owes more). Never edits existing entries. */
export async function addLedgerAdjustment(input: { sellerId: string; amountPaise: number; reason: string; actorId: string; requestKey: string }) {
  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise === 0) throw new PayoutError("Adjustment cannot be zero.");
  if (input.reason.trim().length < 5) throw new PayoutError("Describe the reason for this adjustment.");
  return db.$transaction(async (tx) => {
    const seller = await tx.seller.findUnique({ where: { id: input.sellerId }, select: { id: true } });
    if (!seller) throw new PayoutError("Supplier not found.");
    try {
      const entry = await tx.sellerLedgerEntry.create({
        data: {
          sellerId: seller.id,
          entryType: "ADJUSTMENT",
          amount: rupees(input.amountPaise),
          description: input.reason.trim().slice(0, 500),
          idempotencyKey: `adjust:${input.requestKey}`,
        },
      });
      await tx.auditLog.create({ data: { actorId: input.actorId, action: "SUPPLIER_LEDGER_ADJUSTMENT", entity: "SellerLedgerEntry", entityId: entry.id, after: { sellerId: seller.id, amountPaise: input.amountPaise, reason: input.reason } } });
      return entry;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new PayoutError("This adjustment was already recorded.");
      throw error;
    }
  });
}
