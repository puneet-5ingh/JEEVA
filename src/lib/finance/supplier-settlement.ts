/**
 * Pure supplier settlement arithmetic (integer paise). No I/O.
 * Unit-tested in tests/supplier-settlement.test.ts.
 *
 * Owner-approved policy (2026-12-13):
 *  - PERCENTAGE commission is charged on the SELLING price (unit price × qty).
 *    FIXED commission is ₹ per unit.
 *  - DEDUCT_SHIPPING_AND_COMMISSION deducts the shipping CHARGED TO THE
 *    CUSTOMER, split across order items in proportion to their line value.
 *  - FULL_ACTUAL_COST pays supplier cost × qty with no deductions.
 *  - Seller offers (owner-approved, 2026-12-22) are funded by the seller in
 *    both modes: the offer discount and any delivery charge waived by the
 *    seller's free-shipping offer are deducted from the payable.
 *  - Accrual happens only after delivery + the return window (see service).
 */

export type SettlementMode = "FULL_ACTUAL_COST" | "DEDUCT_SHIPPING_AND_COMMISSION";
export type CommissionType = "PERCENTAGE" | "FIXED";

export type SettlementLineInput = {
  quantity: number;
  unitPricePaise: number;
  /** Supplier cost per unit (snapshot at order time). */
  costPaise: number;
  commissionType: CommissionType | null;
  /** Percent (e.g. 10 = 10%, up to 2 decimals) or ₹ per unit, as entered on the supplier. */
  commissionValue: number | null;
  /** This item's share of customer-paid shipping (paise). */
  shippingSharePaise: number;
  /** Seller-funded offer discount + waived delivery for these units (paise). Default 0. */
  sellerFundedPaise?: number;
};

export type SettlementBreakdown = {
  costTotalPaise: number;
  commissionPaise: number;
  shippingDeductionPaise: number;
  /** Seller-funded offers deducted (discount + waived delivery). */
  sellerFundedPaise: number;
  /** What JEEVA owes the supplier for this item (never negative). */
  payablePaise: number;
  /** Shortfall when deductions exceed cost; carried as a separate debit, never hidden. */
  excessDeductionPaise: number;
};

function assertPaise(value: number, label: string) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`INVALID_${label}`);
}

/** Commission in paise, rounded half-up to the paisa. */
export function commissionPaise(line: Pick<SettlementLineInput, "quantity" | "unitPricePaise" | "commissionType" | "commissionValue">): number {
  if (!line.commissionType || line.commissionValue === null) return 0;
  if (!Number.isFinite(line.commissionValue) || line.commissionValue < 0) throw new Error("INVALID_COMMISSION");
  if (line.commissionType === "PERCENTAGE") {
    if (line.commissionValue > 100) throw new Error("INVALID_COMMISSION");
    // Work in basis points (1/100 of a percent) to avoid float drift.
    const bps = Math.round(line.commissionValue * 100);
    return Math.floor((line.unitPricePaise * line.quantity * bps + 5000) / 10000);
  }
  return Math.round(line.commissionValue * 100) * line.quantity;
}

export function settleLine(mode: SettlementMode, line: SettlementLineInput): SettlementBreakdown {
  if (!Number.isInteger(line.quantity) || line.quantity < 1) throw new Error("INVALID_QUANTITY");
  assertPaise(line.unitPricePaise, "PRICE");
  assertPaise(line.costPaise, "COST");
  assertPaise(line.shippingSharePaise, "SHIPPING");
  const sellerFunded = line.sellerFundedPaise ?? 0;
  assertPaise(sellerFunded, "SELLER_FUNDED");
  const costTotalPaise = line.costPaise * line.quantity;
  if (mode === "FULL_ACTUAL_COST") {
    const raw = costTotalPaise - sellerFunded;
    return { costTotalPaise, commissionPaise: 0, shippingDeductionPaise: 0, sellerFundedPaise: sellerFunded, payablePaise: Math.max(0, raw), excessDeductionPaise: raw < 0 ? -raw : 0 };
  }
  const commission = commissionPaise(line);
  const shipping = line.shippingSharePaise;
  const raw = costTotalPaise - commission - shipping - sellerFunded;
  return {
    costTotalPaise,
    commissionPaise: commission,
    shippingDeductionPaise: shipping,
    sellerFundedPaise: sellerFunded,
    payablePaise: Math.max(0, raw),
    excessDeductionPaise: raw < 0 ? -raw : 0,
  };
}

/**
 * Split customer-paid shipping across order items by line value so the
 * shares add up to the shipping total exactly (largest-remainder method).
 */
export function allocateShipping(lineTotalsPaise: number[], shippingPaise: number): number[] {
  assertPaise(shippingPaise, "SHIPPING");
  for (const value of lineTotalsPaise) assertPaise(value, "LINE");
  const total = lineTotalsPaise.reduce((sum, value) => sum + value, 0);
  if (lineTotalsPaise.length === 0) return [];
  if (total === 0) {
    const base = Math.floor(shippingPaise / lineTotalsPaise.length);
    const shares = lineTotalsPaise.map(() => base);
    for (let i = 0; i < shippingPaise - base * shares.length; i += 1) shares[i]! += 1;
    return shares;
  }
  const exact = lineTotalsPaise.map((value) => (shippingPaise * value) / total);
  const shares = exact.map(Math.floor);
  let left = shippingPaise - shares.reduce((sum, value) => sum + value, 0);
  const order = exact.map((value, index) => ({ index, frac: value - Math.floor(value) })).sort((a, b) => b.frac - a.frac || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    shares[index]! += 1;
    left -= 1;
  }
  return shares;
}

/** A payable is due only after delivery plus the full return window. */
export function isPastReturnWindow(deliveredAt: Date, windowDays: number, now: Date): boolean {
  return now.getTime() >= deliveredAt.getTime() + windowDays * 86400000;
}

/** Proportional reversal for a partial refund/return of `returnedQty` units. */
export function proportionalReversal(payablePaise: number, totalQty: number, returnedQty: number): number {
  if (!Number.isInteger(totalQty) || totalQty < 1 || !Number.isInteger(returnedQty) || returnedQty < 0 || returnedQty > totalQty) {
    throw new Error("INVALID_REVERSAL_QTY");
  }
  return Math.round((payablePaise * returnedQty) / totalQty);
}
