import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";
import { isSameOriginRequest } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(190),
  role: z.enum(["MANAGER", "STAFF", "VIEWER"]).default("STAFF"),
});

// Records a team invite for an existing JEEVA account. Portal access for team members is not switched on yet.
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const auth = await requireActiveSeller();
  if ("error" in auth) return auth.error;
  const parsed = inviteSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and role." }, { status: 400 });

  const user = await db.user.findUnique({ where: { email: parsed.data.email }, select: { id: true } });
  if (!user) return NextResponse.json({ error: "No JEEVA account with this email. Ask them to sign up first." }, { status: 404 });
  if (user.id === auth.customer.id) return NextResponse.json({ error: "You are already the owner of this store." }, { status: 400 });

  const existing = await db.teamMember.findUnique({
    where: { sellerId_userId: { sellerId: auth.seller.id, userId: user.id } },
    select: { id: true, status: true },
  });
  if (existing && existing.status !== "REMOVED") {
    return NextResponse.json({ error: "This person is already on your team." }, { status: 409 });
  }

  const member = existing
    ? await db.teamMember.update({
        where: { id: existing.id },
        data: { status: "INVITED", role: parsed.data.role, removedAt: null, invitedById: auth.customer.id, invitedAt: new Date(), acceptedAt: null },
        select: { id: true, status: true },
      })
    : await db.teamMember.create({
        data: { sellerId: auth.seller.id, userId: user.id, role: parsed.data.role, status: "INVITED", invitedById: auth.customer.id },
        select: { id: true, status: true },
      });
  return NextResponse.json({ ok: true, member }, { status: 201 });
}
