import { NextRequest, NextResponse } from "next/server";
import { requireOwner } from "@/lib/admin-api";
import { addDays, istDateKey, istDayStart } from "@/lib/ist";
import { loadTaxLines } from "@/lib/tax-report";

export const dynamic = "force-dynamic";

const cell = (value: unknown) => {
  const text = value === null || value === undefined ? "" : String(value);
  // Spreadsheet-safe: values starting with = + - @ are not run as formulas.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};

/** Line-level GST working sheet as CSV for the chosen IST days. */
export async function GET(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("error" in auth) return auth.error;
  const p = request.nextUrl.searchParams;
  const from = istDayStart(p.get("from")) ?? istDayStart(istDateKey(new Date()).slice(0, 7) + "-01")!;
  const to = istDayStart(p.get("to")) ?? istDayStart(istDateKey(new Date()))!;
  const lines = await loadTaxLines(from, addDays(to, 1));
  const header = ["Order", "Date (IST)", "Status", "Item", "SKU", "HSN", "GST rate %", "Qty", "Gross incl. GST", "Taxable value", "IGST", "CGST", "SGST", "Seller", "Seller GSTIN", "From state", "To state"];
  const rows = lines.map((l) => [l.orderNumber, istDateKey(l.placedAt), l.orderStatus, l.title, l.sku, l.hsn ?? "", l.ratePercent, l.quantity, l.gross.toFixed(2), l.taxable.toFixed(2), l.igst.toFixed(2), l.cgst.toFixed(2), l.sgst.toFixed(2), l.sellerName, l.sellerGstin ?? "", l.fromState, l.toState]);
  const csv = [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
  await import("@/lib/db").then(({ db }) => db.auditLog.create({ data: { actorId: auth.owner.id, action: "TAX_REPORT_EXPORTED", entity: "Report", entityId: "gst", after: { from: istDateKey(from), to: istDateKey(to), lines: lines.length } } }));
  return new NextResponse("\uFEFF" + csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="jeeva-gst-${istDateKey(from)}-to-${istDateKey(to)}.csv"`, "Cache-Control": "no-store" },
  });
}
