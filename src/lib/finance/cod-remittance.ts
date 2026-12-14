/**
 * Pure COD remittance arithmetic (unit-tested in tests/cod-remittance.test.ts).
 * All amounts are integer paise.
 */

export type RemittanceLineInput = {
  shipmentId: string;
  expectedPaise: number;
  collectedPaise: number;
  deductionPaise: number;
};

export type RemittanceCheck =
  | { ok: true; collectedTotalPaise: number; deductionTotalPaise: number; netPaise: number; shortfallPaise: number }
  | { ok: false; error: string };

/**
 * Validate a courier remittance batch against the bank credit actually received.
 * The batch is accepted only when Σcollected − Σdeductions equals the bank
 * credit exactly. A collected amount above the expected amount is rejected
 * (a sign of mismatched parcels). Shortfalls are allowed but reported.
 */
export function checkRemittance(lines: RemittanceLineInput[], bankCreditPaise: number): RemittanceCheck {
  if (lines.length === 0) return { ok: false, error: "Select at least one delivered COD parcel." };
  const ids = new Set<string>();
  let collected = 0;
  let deductions = 0;
  let shortfall = 0;
  for (const line of lines) {
    for (const value of [line.expectedPaise, line.collectedPaise, line.deductionPaise]) {
      if (!Number.isSafeInteger(value) || value < 0) return { ok: false, error: "Amounts must be non-negative." };
    }
    if (ids.has(line.shipmentId)) return { ok: false, error: "A parcel appears twice in this remittance." };
    ids.add(line.shipmentId);
    if (line.collectedPaise > line.expectedPaise) {
      return { ok: false, error: "A parcel's collected amount exceeds the COD amount due. Check that you matched the right parcel." };
    }
    if (line.deductionPaise > line.collectedPaise) return { ok: false, error: "A deduction exceeds the amount collected for that parcel." };
    collected += line.collectedPaise;
    deductions += line.deductionPaise;
    shortfall += line.expectedPaise - line.collectedPaise;
  }
  if (!Number.isSafeInteger(bankCreditPaise) || bankCreditPaise < 0) return { ok: false, error: "Enter the bank credit amount." };
  const net = collected - deductions;
  if (net !== bankCreditPaise) {
    return {
      ok: false,
      error: `Collected (₹${(collected / 100).toFixed(2)}) − deductions (₹${(deductions / 100).toFixed(2)}) = ₹${(net / 100).toFixed(2)}, but the bank credit is ₹${(bankCreditPaise / 100).toFixed(2)}. Amounts must match exactly.`,
    };
  }
  return { ok: true, collectedTotalPaise: collected, deductionTotalPaise: deductions, netPaise: net, shortfallPaise: shortfall };
}

/** Parse a rupee string ("1,299.50") into paise; null when invalid. */
export function rupeesToPaise(value: string | number): number | null {
  const text = typeof value === "number" ? String(value) : value.replace(/[,\s₹]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [whole, frac = ""] = text.split(".");
  const paise = Number(whole) * 100 + Number((frac + "00").slice(0, 2));
  return Number.isSafeInteger(paise) ? paise : null;
}
