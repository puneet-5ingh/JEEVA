import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { isSameOriginRequest } from "@/lib/request-origin";
import { requireActiveSeller } from "@/lib/seller-fulfilment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Sellers edit only their own store's public contact basics. Commission, bank, PAN and status are never accepted here.
const bodySchema = z.object({
  businessName: z.string().trim().min(2, "Store name needs at least 2 characters.").max(120),
  email: z.string().trim().email("Enter a valid email.").max(160).or(z.literal("")),
  phone: z.string().trim().regex(/^[0-9+\- ]{6,20}$/, "Enter a valid phone number.").or(z.literal("")),
});

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const session = await requireActiveSeller();
  if ("error" in session) return session.error;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Check the details." }, { status: 400 });

  const before = await db.seller.findUnique({ where: { id: session.seller.id }, select: { businessName: true, email: true, phone: true } });
  const updated = await db.seller.update({
    where: { id: session.seller.id },
    data: { businessName: parsed.data.businessName, email: parsed.data.email || null, phone: parsed.data.phone || null },
    select: { businessName: true, email: true, phone: true },
  });
  await db.auditLog.create({
    data: { actorId: session.customer.id, action: "SELLER_STORE_UPDATE", entity: "Seller", entityId: session.seller.id, before: before ?? undefined, after: updated },
  });
  return NextResponse.json({ ok: true, seller: updated });
}
