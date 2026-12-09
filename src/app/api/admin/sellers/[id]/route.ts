import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  businessName: z.string().trim().max(160).nullable().optional(),
  email: z.string().trim().email().max(180).nullable().optional().or(z.literal("")),
  phone: z.string().trim().min(7).max(20).nullable().optional(),
  gstin: z.string().trim().max(20).nullable().optional(),
  commissionType: z.enum(["PERCENTAGE", "FIXED"]).optional(),
  commissionValue: z.coerce.number().min(0).max(100000).optional(),
  settlementMode: z.enum(["FULL_ACTUAL_COST", "DEDUCT_SHIPPING_AND_COMMISSION"]).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  if (!validOrigin(request)) return NextResponse.json({ success: false, error: "Invalid request origin." }, { status: 403 });

  const { id } = await context.params;
  if (!id) return NextResponse.json({ success: false, error: "Seller ID is required." }, { status: 400 });

  try {
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json({ success: false, error: parsed.error.issues[0]?.message ?? "Invalid seller details." }, { status: 400 });
    }

    const data = parsed.data;
    const existing = await db.seller.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ success: false, error: "Seller not found." }, { status: 404 });

    const seller = await db.seller.update({
      where: { id },
      data: {
        ...data,
        email: data.email === "" ? null : data.email,
        businessName: data.businessName === "" ? null : data.businessName,
        phone: data.phone === "" ? null : data.phone,
        gstin: data.gstin === "" ? null : data.gstin,
      },
    });

    return NextResponse.json({ success: true, seller });
  } catch {
    return NextResponse.json({ success: false, error: "Seller could not be updated." }, { status: 500 });
  }
}
