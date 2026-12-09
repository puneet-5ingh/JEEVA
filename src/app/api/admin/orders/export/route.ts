import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";
const allowedStatuses = ["ORDER_PLACED","PENDING_CONFIRMATION","CONFIRMED","PROCESSING","PACKING","SHIPPED","OUT_FOR_DELIVERY","DELIVERED","CANCELLED","RETURN_REQUESTED","RETURNED","REFUNDED"];
function csv(value: unknown) {
  const text = value === null || value === undefined ? "" : value instanceof Date ? value.toISOString() : typeof value === "object" ? JSON.stringify(value) : String(value);
  return '"' + text.replace(/"/g, '""') + '"';
}
function date(value: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const d = new Date(value + "T00:00:00.000Z");
  return Number.isNaN(d.getTime()) ? undefined : d;
}
export async function GET(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  const p = request.nextUrl.searchParams;
  const q = (p.get("q") || "").trim().slice(0,100);
  const status = allowedStatuses.includes(p.get("status") || "") ? p.get("status")! : undefined;
  const payment = (p.get("payment") || "").trim().slice(0,40);
  const supplier = (p.get("supplier") || "").trim().slice(0,80);
  const from = date(p.get("from")), end = date(p.get("to"));
  const to = end ? new Date(end.getTime()+86400000) : undefined;
  const where = {
    ...(status ? { status: status as never } : {}),
    ...(payment ? { paymentMethodLabel: { contains: payment, mode: "insensitive" as const } } : {}),
    ...(supplier ? { items: { some: { sellerId: supplier } } } : {}),
    ...(from || to ? { placedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
    ...(q ? { OR: [{ orderNumber: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }, { phone: { contains: q, mode: "insensitive" as const } }] } : {}),
  };
  const orders = await db.order.findMany({
    where, orderBy: { placedAt: "desc" }, take: 5001,
    include: {
      items: { select: { titleSnapshot: true, skuSnapshot: true, quantity: true, sellerNameSnapshot: true, sellerBusinessNameSnapshot: true } },
      payments: { select: { provider: true, method: true, status: true, amount: true, providerPaymentId: true } },
      refunds: { select: { amount: true, status: true, providerRefundId: true } },
      shipments: { select: { courier: true, trackingNumber: true, status: true, estimatedDeliveryAt: true } },
    },
  });
  const truncated = orders.length > 5000;
  const header = ["Order Number","Placed At","Status","Customer Email","Phone","Payment Method","Grand Total INR","Items","Internal Suppliers","Payment Records","Refund Records","Shipments"];
  const rows = orders.slice(0,5000).map(o => [
    o.orderNumber,o.placedAt,o.status,o.email,o.phone,o.paymentMethodLabel,o.grandTotal.toString(),
    o.items.map(i => i.titleSnapshot + " [" + i.skuSnapshot + "] x" + i.quantity).join(" | "),
    [...new Set(o.items.map(i => i.sellerBusinessNameSnapshot || i.sellerNameSnapshot).filter(Boolean))].join(" | "),
    o.payments.map(x => x.provider + ":" + x.status + ":" + x.amount.toString() + (x.providerPaymentId ? ":" + x.providerPaymentId : "")).join(" | "),
    o.refunds.map(x => x.status + ":" + x.amount.toString() + (x.providerRefundId ? ":" + x.providerRefundId : "")).join(" | "),
    o.shipments.map(x => [x.courier,x.trackingNumber,x.status,x.estimatedDeliveryAt?.toISOString()].filter(Boolean).join(":")).join(" | "),
  ]);
  const body = [header,...rows].map(row => row.map(csv).join(",")).join("\r\n");
  return new NextResponse("\uFEFF" + body, { headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="jeeva-orders-' + new Date().toISOString().slice(0,10) + '.csv"',
    "Cache-Control": "no-store",
    "X-Export-Truncated": truncated ? "true" : "false",
  }});
}
