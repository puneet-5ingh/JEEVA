import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";

export const dynamic = "force-dynamic";

const TYPES = ["orders", "returns", "ledger", "products"] as const;
type ReportType = (typeof TYPES)[number];

function csvCell(value: unknown) {
  const text = value === null || value === undefined ? "" : value instanceof Date ? value.toISOString() : String(value);
  // Guard against spreadsheet formula injection.
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
function toCsv(headers: string[], rows: unknown[][]) {
  return [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// Seller-scoped CSV exports. Every query filters by the seller resolved on the server.
export async function GET(request: Request) {
  const auth = await requireActiveSeller();
  if ("error" in auth) return auth.error;
  const url = new URL(request.url);
  const type = url.searchParams.get("type") as ReportType | null;
  if (!type || !TYPES.includes(type)) return NextResponse.json({ error: "Unknown report" }, { status: 400 });
  const days = [7, 30, 90, 365].includes(Number(url.searchParams.get("range"))) ? Number(url.searchParams.get("range")) : 30;
  const since = new Date(Date.now() - days * 86_400_000);
  const sellerId = auth.seller.id;

  let csv: string;
  let name: string;
  if (type === "orders") {
    const items = await db.orderItem.findMany({
      where: { sellerId, order: { placedAt: { gte: since }, status: { notIn: ["CANCELLED", "PAYMENT_PENDING"] } } },
      orderBy: { order: { placedAt: "desc" } }, take: 5000,
      select: { quantity: true, lineTotal: true, titleSnapshot: true, skuSnapshot: true, order: { select: { orderNumber: true, placedAt: true, status: true } } },
    });
    csv = toCsv(["Order", "Placed", "Order status", "SKU", "Product", "Quantity", "Line total (INR)"], items.map((i) => [i.order.orderNumber, i.order.placedAt, i.order.status, i.skuSnapshot, i.titleSnapshot, i.quantity, i.lineTotal]));
    name = "orders";
  } else if (type === "returns") {
    const returns = await db.returnRequest.findMany({
      where: { orderItem: { sellerId }, createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 5000,
      select: { quantity: true, reason: true, status: true, createdAt: true, orderItem: { select: { titleSnapshot: true, skuSnapshot: true, order: { select: { orderNumber: true } } } } },
    });
    csv = toCsv(["Order", "Requested", "SKU", "Product", "Quantity", "Reason", "Status"], returns.map((r) => [r.orderItem.order.orderNumber, r.createdAt, r.orderItem.skuSnapshot, r.orderItem.titleSnapshot, r.quantity, r.reason, r.status]));
    name = "returns";
  } else if (type === "ledger") {
    const entries = await db.sellerLedgerEntry.findMany({
      where: { sellerId, createdAt: { gte: since } }, orderBy: { createdAt: "desc" }, take: 5000,
      select: { createdAt: true, entryType: true, amount: true, description: true },
    });
    csv = toCsv(["Date", "Type", "Amount (INR)", "Description"], entries.map((e) => [e.createdAt, e.entryType, e.amount.toString(), e.description]));
    name = "ledger";
  } else {
    const variants = await db.productVariant.findMany({
      where: { product: { sellerId } }, orderBy: { sku: "asc" }, take: 5000,
      select: { sku: true, stock: true, lowStockThreshold: true, isActive: true, product: { select: { title: true, status: true } } },
    });
    csv = toCsv(["SKU", "Product", "Product status", "Stock", "Low-stock threshold", "Variant active"], variants.map((v) => [v.sku, v.product.title, v.product.status, v.stock, v.lowStockThreshold, v.isActive ? "yes" : "no"]));
    name = "products";
  }

  return new NextResponse(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="seller-${name}-${days}-days.csv"`,
      "cache-control": "no-store",
    },
  });
}
