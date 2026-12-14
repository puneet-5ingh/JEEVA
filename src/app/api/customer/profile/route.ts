import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";
export const runtime = "nodejs";
export async function GET() {
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const [addresses, orders] = await Promise.all([
    db.address.findMany({ where: { userId: customer.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] }),
    db.order.findMany({ where: { userId: customer.id }, orderBy: { placedAt: "desc" }, take: 25, select: { id: true, orderNumber: true, status: true, grandTotal: true, placedAt: true, estimatedDeliveryAt: true } }),
  ]);
  return NextResponse.json({ customer, addresses, orders }, { headers: { "Cache-Control": "no-store" } });
}
const schema = z.object({ name: z.string().trim().min(2).max(80), phone: z.string().trim().regex(/^[6-9][0-9]{9}$/).or(z.literal("")) });
export async function PATCH(request: NextRequest) {if(!isSameOriginRequest(request))return NextResponse.json({error:"Cross-origin request rejected."},{status:403});
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid name and 10-digit mobile number." }, { status: 400 });
  try {
    const updated = await db.user.update({ where: { id: customer.id }, data: { name: parsed.data.name, phone: parsed.data.phone || null }, select: { id: true, name: true, email: true, phone: true } });
    return NextResponse.json({ success: true, customer: updated });
  } catch { return NextResponse.json({ error: "This mobile number may already be linked to another account." }, { status: 409 }); }
}
