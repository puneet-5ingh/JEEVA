import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";
import { isSameOriginRequest } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ message: z.string().trim().min(2).max(2000) });

// A seller can reply only on tickets linked to their own store. The customer sees the reply tagged as seller.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const auth = await requireActiveSeller();
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Write a reply of at least 2 characters." }, { status: 400 });

  const ticket = await db.supportTicket.findFirst({ where: { id, sellerId: auth.seller.id }, select: { id: true, status: true } });
  if (!ticket) return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  if (ticket.status === "CLOSED" || ticket.status === "RESOLVED") return NextResponse.json({ error: "This ticket is closed." }, { status: 409 });

  await db.$transaction([
    db.supportMessage.create({ data: { ticketId: ticket.id, body: `[Seller] ${parsed.data.message}`, fromStaff: true } }),
    db.supportTicket.update({ where: { id: ticket.id }, data: { status: "PENDING_CUSTOMER" } }),
  ]);
  return NextResponse.json({ ok: true }, { status: 201 });
}
