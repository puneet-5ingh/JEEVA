import { NextRequest, NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/request-origin";
import { z } from "zod";
import { db } from "@/lib/db";
import { getCustomerSession } from "@/lib/customer-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const [addresses, orders, seller] = await Promise.all([
    db.address.findMany({ where: { userId: customer.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] }),
    db.order.findMany({
      where: { userId: customer.id },
      orderBy: { placedAt: "desc" },
      take: 25,
      select: { id: true, orderNumber: true, status: true, grandTotal: true, placedAt: true, estimatedDeliveryAt: true },
    }),
    db.seller.findUnique({ where: { userId: customer.id }, select: { status: true } }),
  ]);

  // The header sends approved sellers to their seller panel instead of the application page.
  return NextResponse.json({ customer, addresses, orders, isSeller: seller?.status === "ACTIVE" }, { headers: { "Cache-Control": "no-store" } });
}

// Every field is optional so the account page can save profile details and privacy choices separately.
const schema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80).optional(),
  phone: z.string().trim().regex(/^[6-9][0-9]{9}$/, "Enter a valid 10-digit mobile number.").or(z.literal("")).optional(),
  consentPersonalization: z.boolean().optional(),
  consentMarketing: z.boolean().optional(),
  consentCartReminders: z.boolean().optional(),
});

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });

  const customer = await getCustomerSession();
  if (!customer) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check the details and try again." }, { status: 400 });
  }
  const input = parsed.data;
  const consentChanged = [input.consentPersonalization, input.consentMarketing, input.consentCartReminders].some((value) => value !== undefined);

  try {
    const updated = await db.user.update({
      where: { id: customer.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone || null } : {}),
        ...(input.consentPersonalization !== undefined ? { consentPersonalization: input.consentPersonalization } : {}),
        ...(input.consentMarketing !== undefined ? { consentMarketing: input.consentMarketing } : {}),
        ...(input.consentCartReminders !== undefined ? { consentCartReminders: input.consentCartReminders } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        consentPersonalization: true,
        consentMarketing: true,
        consentCartReminders: true,
      },
    });

    if (consentChanged) {
      await db.auditLog.create({
        data: {
          actorId: customer.id,
          action: "CUSTOMER_CONSENT_UPDATED",
          entity: "User",
          entityId: customer.id,
          after: {
            consentPersonalization: updated.consentPersonalization,
            consentMarketing: updated.consentMarketing,
            consentCartReminders: updated.consentCartReminders,
          },
        },
      });
    }

    return NextResponse.json({ success: true, customer: updated });
  } catch {
    return NextResponse.json({ error: "This mobile number may already be linked to another account." }, { status: 409 });
  }
}
