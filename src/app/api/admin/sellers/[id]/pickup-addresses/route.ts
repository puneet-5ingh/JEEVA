import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const addressSchema = z.object({
  label: z.string().trim().min(2).max(80),
  contactName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(20),
  email: z.string().trim().email().optional().or(z.literal("")),
  line1: z.string().trim().min(3).max(180),
  line2: z.string().trim().max(180).optional(),
  landmark: z.string().trim().max(120).optional(),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pincode: z.string().trim().regex(/^[0-9]{6}$/, "PIN code must be 6 digits."),
  gstin: z.string().trim().max(20).optional(),
  shiprocketPickupLocation: z.string().trim().max(80).optional(),
  isDefault: z.boolean().default(false),
});

// Strict same-origin check: requests without an Origin header are rejected.
function validOrigin(request: NextRequest) {
  return isSameOriginRequest(request);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  const seller = await db.seller.findUnique({ where: { id }, select: { id: true } });
  if (!seller) return NextResponse.json({ success: false, error: "Seller not found." }, { status: 404 });

  const addresses = await db.pickupAddress.findMany({
    where: { sellerId: id },
    orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ success: true, addresses });
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (!validOrigin(request)) return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });

  const { id } = await context.params;
  try {
    const parsed = addressSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid address." }, { status: 400 });
    }

    const seller = await db.seller.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!seller) return NextResponse.json({ success: false, error: "Seller not found." }, { status: 404 });
    if (seller.status !== "ACTIVE") {
      return NextResponse.json({ success: false, error: "Activate this seller before adding a pickup address." }, { status: 400 });
    }

    const data = parsed.data;
    const address = await db.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.pickupAddress.updateMany({
          where: { sellerId: id },
          data: { isDefault: false },
        });
      }

      return tx.pickupAddress.create({
        data: {
          sellerId: id,
          label: data.label,
          contactName: data.contactName,
          phone: data.phone,
          email: data.email || null,
          line1: data.line1,
          line2: data.line2 || null,
          landmark: data.landmark || null,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          country: "India",
          gstin: data.gstin || null,
          shiprocketPickupLocation: data.shiprocketPickupLocation || null,
          isDefault: data.isDefault,
          isActive: true,
        },
      });
    });

    return NextResponse.json({ success: true, address }, { status: 201 });
  } catch {
    return NextResponse.json({ success: false, error: "Pickup address could not be saved." }, { status: 500 });
  }
}
