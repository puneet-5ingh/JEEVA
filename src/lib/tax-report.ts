import { db } from "@/lib/db";

/**
 * GST working report for the owner and their CA. Prices on JEEVA include GST, so for every sold line:
 *   taxable value = gross ÷ (1 + rate), GST = gross − taxable value.
 * Same state (pickup state = delivery state) → CGST + SGST; otherwise IGST.
 * Rates and HSN codes come from the product today (orders do not keep a tax snapshot), so a later
 * change to a product's rate changes older months. This is a working sheet, not a GST return.
 */

export type TaxLine = {
  orderNumber: string; placedAt: Date; orderStatus: string; title: string; sku: string; hsn: string | null; ratePercent: number;
  quantity: number; gross: number; taxable: number; igst: number; cgst: number; sgst: number;
  sellerName: string; sellerGstin: string | null; fromState: string; toState: string;
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const normState = (value: unknown) => (typeof value === "string" ? value.trim().toLowerCase() : "");

export async function loadTaxLines(from: Date, toExclusive: Date): Promise<TaxLine[]> {
  const defaultPickup = await db.pickupAddress.findFirst({ where: { isDefault: true }, select: { state: true } });
  const items = await db.orderItem.findMany({
    where: { order: { isDemo: false, status: { not: "CANCELLED" }, placedAt: { gte: from, lt: toExclusive } } },
    orderBy: { order: { placedAt: "asc" } },
    take: 50000,
    select: {
      titleSnapshot: true, skuSnapshot: true, quantity: true, lineTotal: true, pickupAddressSnapshot: true,
      sellerBusinessNameSnapshot: true, sellerNameSnapshot: true,
      order: { select: { orderNumber: true, placedAt: true, status: true, shippingAddress: true } },
      product: { select: { hsnCode: true, taxRate: true } },
      seller: { select: { gstin: true } },
    },
  });
  return items.map((item) => {
    const gross = Number(item.lineTotal);
    const ratePercent = Number(item.product.taxRate);
    const taxable = ratePercent > 0 ? round2(gross / (1 + ratePercent / 100)) : gross;
    const tax = round2(gross - taxable);
    const pickup = (item.pickupAddressSnapshot ?? {}) as Record<string, unknown>;
    const ship = (item.order.shippingAddress ?? {}) as Record<string, unknown>;
    const fromState = (typeof pickup.state === "string" && pickup.state) || defaultPickup?.state || "";
    const toState = typeof ship.state === "string" ? ship.state : "";
    const intra = fromState !== "" && normState(fromState) === normState(toState);
    const half = round2(tax / 2);
    return {
      orderNumber: item.order.orderNumber, placedAt: item.order.placedAt, orderStatus: item.order.status,
      title: item.titleSnapshot, sku: item.skuSnapshot, hsn: item.product.hsnCode, ratePercent, quantity: item.quantity,
      gross, taxable, igst: intra ? 0 : tax, cgst: intra ? half : 0, sgst: intra ? round2(tax - half) : 0,
      sellerName: item.sellerBusinessNameSnapshot || item.sellerNameSnapshot || "JEEVA store", sellerGstin: item.seller?.gstin ?? null,
      fromState, toState,
    };
  });
}

type Totals = { quantity: number; gross: number; taxable: number; igst: number; cgst: number; sgst: number };
const empty = (): Totals => ({ quantity: 0, gross: 0, taxable: 0, igst: 0, cgst: 0, sgst: 0 });
function add(t: Totals, l: TaxLine) {
  t.quantity += l.quantity; t.gross += l.gross; t.taxable += l.taxable; t.igst += l.igst; t.cgst += l.cgst; t.sgst += l.sgst;
}

export function summariseTax(lines: TaxLine[]) {
  const total = empty();
  const byHsn = new Map<string, Totals & { hsn: string; ratePercent: number }>();
  const bySeller = new Map<string, Totals & { seller: string; gstin: string | null }>();
  let missingHsn = 0;
  let zeroRate = 0;
  for (const line of lines) {
    add(total, line);
    if (!line.hsn) missingHsn += 1;
    if (line.ratePercent === 0) zeroRate += 1;
    const hKey = `${line.hsn ?? "—"}|${line.ratePercent}`;
    const h = byHsn.get(hKey) ?? { ...empty(), hsn: line.hsn ?? "Missing HSN", ratePercent: line.ratePercent };
    add(h, line);
    byHsn.set(hKey, h);
    const sKey = `${line.sellerName}|${line.sellerGstin ?? ""}`;
    const s = bySeller.get(sKey) ?? { ...empty(), seller: line.sellerName, gstin: line.sellerGstin };
    add(s, line);
    bySeller.set(sKey, s);
  }
  return { total, byHsn: [...byHsn.values()].sort((a, b) => b.taxable - a.taxable), bySeller: [...bySeller.values()].sort((a, b) => b.gross - a.gross), missingHsn, zeroRate };
}
