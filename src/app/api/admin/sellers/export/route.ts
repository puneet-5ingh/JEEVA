import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Spreadsheet-safe cell: quotes it and neutralises formula injection (=, +, -, @). */
function cell(value: unknown) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

/**
 * Owner-only export of every seller profile and every seller application in one sheet.
 * Bank account numbers are never exported; only the last four digits are included.
 */
export async function GET(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });

  const [sellers, applications] = await Promise.all([
    db.seller.findMany({
      orderBy: { createdAt: "desc" },
      take: 5001,
      select: {
        id: true, name: true, businessName: true, email: true, phone: true, gstin: true, pan: true,
        status: true, commissionType: true, commissionValue: true, bankAccountHolder: true,
        bankAccountLast4: true, bankIfsc: true, approvedAt: true, createdAt: true,
        pickupAddresses: { where: { isDefault: true }, take: 1, select: { line1: true, city: true, state: true, pincode: true } },
        _count: { select: { products: true } },
      },
    }),
    db.sellerApplication.findMany({
      orderBy: { createdAt: "desc" },
      take: 5001,
      select: {
        id: true, status: true, businessName: true, contactName: true, email: true, phone: true,
        gstin: true, pan: true, addressLine1: true, city: true, state: true, pincode: true,
        bankAccountHolder: true, bankAccountLast4: true, bankIfsc: true, adminNote: true,
        reviewedAt: true, createdAt: true, sellerId: true,
      },
    }),
  ]);

  const truncated = sellers.length > 5000 || applications.length > 5000;
  const header = [
    "Record type", "Seller ID", "Application ID", "Status", "Business name", "Contact name", "Email", "Phone",
    "GSTIN", "PAN", "Pickup address", "City", "State", "Pincode", "Bank account holder",
    "Bank account (last 4)", "IFSC", "Commission type", "Commission value", "Products", "Admin note",
    "Applied / created", "Approved / reviewed",
  ];

  const sellerRows = sellers.slice(0, 5000).map((s) => {
    const pickup = s.pickupAddresses[0];
    return [
      "SELLER", s.id, "", s.status, s.businessName ?? s.name, s.name, s.email, s.phone, s.gstin, s.pan,
      pickup?.line1 ?? "", pickup?.city ?? "", pickup?.state ?? "", pickup?.pincode ?? "",
      s.bankAccountHolder, s.bankAccountLast4 ? "****" + s.bankAccountLast4 : "", s.bankIfsc,
      s.commissionType, s.commissionValue?.toString() ?? "", s._count.products, "",
      s.createdAt.toISOString(), s.approvedAt?.toISOString() ?? "",
    ];
  });

  const applicationRows = applications.slice(0, 5000).map((a) => [
    "APPLICATION", a.sellerId ?? "", a.id, a.status, a.businessName, a.contactName, a.email, a.phone,
    a.gstin ?? "", a.pan, a.addressLine1, a.city, a.state, a.pincode, a.bankAccountHolder,
    "****" + a.bankAccountLast4, a.bankIfsc, "", "", "", a.adminNote ?? "",
    a.createdAt.toISOString(), a.reviewedAt?.toISOString() ?? "",
  ]);

  const body = [header, ...sellerRows, ...applicationRows].map((row) => row.map(cell).join(",")).join("\r\n");

  return new NextResponse("\uFEFF" + body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="jeeva-sellers-' + new Date().toISOString().slice(0, 10) + '.csv"',
      "Cache-Control": "no-store",
      "X-Export-Truncated": truncated ? "true" : "false",
    },
  });
}
