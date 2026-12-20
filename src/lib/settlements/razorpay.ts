export type SettlementRow = {
  line: number;
  paymentId: string;
  amount: number;
  fee: number;
  tax: number;
  settledAmount: number | null;
  refundAmount: number;
};

export type LedgerPayment = {
  providerPaymentId: string;
  orderId: string;
  orderNumber: string;
  amount: number;
  status: string;
  refundedAmount: number;
  capturedAt: Date | null;
};

export type SettlementFinding = {
  code: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  paymentId: string;
  orderNumber: string | null;
  detail: string;
};

/** Accepted header names. Razorpay exports vary, so each field lists common spellings. */
const HEADER_ALIASES: Record<"paymentId" | "amount" | "fee" | "tax" | "settledAmount" | "refundAmount", string[]> = {
  paymentId: ["payment_id", "payment id", "entity_id", "entity id"],
  amount: ["amount", "gross_amount", "payment_amount"],
  fee: ["fee", "fees", "fee_amount"],
  tax: ["tax", "gst", "tax_amount"],
  settledAmount: ["settled_amount", "settlement_amount", "net_amount", "settled"],
  refundAmount: ["refund_amount", "refund", "refunded_amount"],
};
const EPS = 0.01;

/** Splits one CSV line, honouring double-quoted fields with commas. */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

function toNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const cleaned = raw.replace(/[₹,\s]/g, "");
  if (cleaned === "") return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/**
 * Parses a settlement export. Amounts are read as rupees. Returns errors instead of
 * guessing when a required column is missing or a number cannot be read.
 */
export function parseSettlementCsv(text: string): { rows: SettlementRow[]; errors: string[] } {
  const errors: string[] = [];
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length < 2) return { rows: [], errors: ["The file has no data rows."] };

  const headers = splitCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const col = (field: keyof typeof HEADER_ALIASES) => {
    const idx = headers.findIndex((h) => HEADER_ALIASES[field].includes(h));
    return idx === -1 ? null : idx;
  };
  const payIdx = col("paymentId");
  const amountIdx = col("amount");
  if (payIdx === null || amountIdx === null) {
    return { rows: [], errors: ["Required columns not found: a payment id column and an amount column."] };
  }
  const feeIdx = col("fee");
  const taxIdx = col("tax");
  const settledIdx = col("settledAmount");
  const refundIdx = col("refundAmount");

  const rows: SettlementRow[] = [];
  lines.slice(1).forEach((line, index) => {
    const cells = splitCsvLine(line);
    const lineNo = index + 2;
    const paymentId = cells[payIdx] ?? "";
    const amount = toNumber(cells[amountIdx]);
    const fee = feeIdx === null ? 0 : toNumber(cells[feeIdx]);
    const tax = taxIdx === null ? 0 : toNumber(cells[taxIdx]);
    const settled = settledIdx === null ? null : toNumber(cells[settledIdx]);
    const refund = refundIdx === null ? 0 : toNumber(cells[refundIdx]);
    if (!paymentId.startsWith("pay_")) { errors.push(`Line ${lineNo}: payment id is missing or not a Razorpay payment id.`); return; }
    if (amount === null || fee === null || tax === null || refund === null || (settledIdx !== null && settled === null)) {
      errors.push(`Line ${lineNo}: a number could not be read.`);
      return;
    }
    rows.push({ line: lineNo, paymentId, amount, fee, tax, settledAmount: settled, refundAmount: refund });
  });
  return { rows, errors };
}

/** Matches each settlement row to the ledger and reports every mismatch. */
export function reconcileSettlement(rows: SettlementRow[], ledger: LedgerPayment[], period: { from: Date; to: Date }) {
  const findings: SettlementFinding[] = [];
  const add = (code: string, severity: SettlementFinding["severity"], paymentId: string, orderNumber: string | null, detail: string) =>
    findings.push({ code, severity, paymentId, orderNumber, detail });

  const byId = new Map(ledger.map((p) => [p.providerPaymentId, p]));
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.paymentId)) {
      add("DUPLICATE_ROW", "HIGH", row.paymentId, null, `Payment appears more than once in the file (line ${row.line}).`);
      continue;
    }
    seen.add(row.paymentId);
    const payment = byId.get(row.paymentId);
    if (!payment) {
      add("PAYMENT_NOT_IN_LEDGER", "HIGH", row.paymentId, null, "Settled by Razorpay, but no matching payment in the shop database.");
      continue;
    }
    const ref = payment.orderNumber;
    if (Math.abs(row.amount - payment.amount) > EPS) {
      add("AMOUNT_MISMATCH", "HIGH", row.paymentId, ref, `Settlement shows ${row.amount.toFixed(2)} INR, the shop records ${payment.amount.toFixed(2)} INR.`);
    }
    if (row.settledAmount !== null && Math.abs(row.amount - row.fee - row.tax - row.settledAmount) > EPS) {
      add("NET_ARITHMETIC_MISMATCH", "MEDIUM", row.paymentId, ref, `Amount minus fee and tax does not equal the settled amount (${row.settledAmount.toFixed(2)} INR).`);
    }
    if (row.refundAmount > payment.refundedAmount + EPS) {
      add("REFUND_NOT_IN_LEDGER", "HIGH", row.paymentId, ref, `Settlement shows a refund of ${row.refundAmount.toFixed(2)} INR, the shop has ${payment.refundedAmount.toFixed(2)} INR processed.`);
    } else if (row.refundAmount + EPS < payment.refundedAmount) {
      add("REFUND_NOT_IN_SETTLEMENT", "MEDIUM", row.paymentId, ref, "The shop has a processed refund that this settlement does not show. It may settle in a later report.");
    }
  }

  // Payments captured in the period that the settlement file does not contain.
  for (const payment of ledger) {
    if (seen.has(payment.providerPaymentId)) continue;
    if (!payment.capturedAt || payment.capturedAt < period.from || payment.capturedAt > period.to) continue;
    add("NOT_IN_SETTLEMENT", "MEDIUM", payment.providerPaymentId, payment.orderNumber, "Captured in this period, but absent from the settlement file. It may settle later.");
  }

  const summary = {
    rows: rows.length,
    matched: rows.filter((r) => byId.has(r.paymentId)).length,
    high: findings.filter((f) => f.severity === "HIGH").length,
    medium: findings.filter((f) => f.severity === "MEDIUM").length,
  };
  return { findings, summary };
}
