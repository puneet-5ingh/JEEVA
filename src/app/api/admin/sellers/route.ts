import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const sellerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  businessName: z.string().trim().max(160).optional().nullable(),
  email: z.string().trim().email().max(180).optional().nullable().or(z.literal("")),
  phone: z.string().trim().min(7).max(20).optional().nullable(),
  gstin: z.string().trim().max(20).optional().nullable(),
  commissionType: z.enum(["PERCENTAGE", "FIXED"]).default("PERCENTAGE"),
  commissionValue: z.coerce.number().min(0).max(100000).default(0),
  settlementMode: z.enum(["FULL_ACTUAL_COST", "DEDUCT_SHIPPING_AND_COMMISSION"]).optional().nullable(),
  notes: z.string().trim().max(2000).optional().nullable(),
});

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

export async function GET(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  try {
    const sellers = await db.seller.findMany({
      orderBy: { createdAt: "desc" },
    });

    const addresses = sellers.length
      ? await db.pickupAddress.findMany({
          where: { sellerId: { in: sellers.map((seller) => seller.id) } },
          orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
        })
      : [];

    return NextResponse.json({
      success: true,
      sellers: sellers.map((seller) => ({
        ...seller,
        pickupAddresses: addresses.filter((address) => address.sellerId === seller.id),
      })),
    });
  } catch {
    return NextResponse.json({ success: false, error: "Could not load sellers." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (!validOrigin(request)) return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });

  try {
    const parsed = sellerSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid seller details." }, { status: 400 });
    }

    const data = parsed.data;
    const seller = await db.seller.create({
      data: {
        name: data.name,
        businessName: data.businessName || null,
        email: data.email || null,
        phone: data.phone || null,
        gstin: data.gstin || null,
        commissionType: data.commissionType,
        commissionValue: data.commissionValue,
        settlementMode: data.settlementMode ?? null,
        notes: data.notes || null,
        status: "ACTIVE",
      },
    });

    return NextResponse.json({ success: true, seller }, { status: 201 });
  } catch {
    return NextResponse.json({ success: false, error: "Seller could not be created. Check for duplicate or invalid details." }, { status: 500 });
  }
}
