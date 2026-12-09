import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("REPLY"), message: z.string().trim().min(2).max(3000) }),
  z.object({ action: z.literal("STATUS"), status: z.enum(["OPEN", "PENDING_CUSTOMER", "RESOLVED", "CLOSED"]), note: z.string().trim().max(300).optional() }),
]);

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  const origin = request.headers.get("origin");
  const appUrl = process.env.APP_URL;
  if (!origin || !appUrl) return NextResponse.json({ error: "Request origin could not be verified." }, { status: 403 });
  try { if (new URL(origin).origin !== new URL(appUrl).origin) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 }); }
  catch { return NextResponse.json({ error: "Invalid request origin." }, { status: 403 }); }

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid support action." }, { status: 400 });
  const { id } = await context.params;

  try {
    const result = await db.$transaction(async tx => {
      const ticket = await tx.supportTicket.findUnique({ where: { id } });
      if (!ticket) throw new Error("TICKET_NOT_FOUND");
      if (parsed.data.action === "REPLY") {
        if (ticket.status === "CLOSED" || ticket.status === "RESOLVED") throw new Error("TICKET_CLOSED");
        const message = await tx.supportMessage.create({ data: { ticketId: ticket.id, body: parsed.data.message, fromStaff: true } });
        await tx.supportTicket.update({ where: { id }, data: { status: "PENDING_CUSTOMER" } });
        await tx.notification.create({
          data: {
            audience: "USER", userId: ticket.userId, channel: "EMAIL", type: "SUPPORT_STAFF_REPLY",
            title: "JEEVA support replied to your request",
            body: "Our support team replied to: " + ticket.subject,
            recipient: ticket.email, status: "PENDING",
            dedupeKey: "support-staff-reply-" + message.id,
            data: { ticketId: ticket.id, messageId: message.id },
          },
        });
        await tx.auditLog.create({ data: { actorId: owner.id, action: "SUPPORT_TICKET_REPLIED", entity: "SupportTicket", entityId: ticket.id, before: { status: ticket.status }, after: { status: "PENDING_CUSTOMER", messageId: message.id }, ip: request.headers.get("x-real-ip")?.slice(0,64) ?? null } });
        return { status: "PENDING_CUSTOMER", messageId: message.id };
      }
      const changed = await tx.supportTicket.updateMany({ where: { id, status: ticket.status }, data: { status: parsed.data.status } });
      if (changed.count !== 1) throw new Error("TICKET_CHANGED");
      await tx.auditLog.create({ data: { actorId: owner.id, action: "SUPPORT_TICKET_STATUS_CHANGED", entity: "SupportTicket", entityId: ticket.id, before: { status: ticket.status }, after: { status: parsed.data.status, note: parsed.data.note || null }, ip: request.headers.get("x-real-ip")?.slice(0,64) ?? null } });
      return { status: parsed.data.status };
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    const errors: Record<string, { message: string; status: number }> = {
      TICKET_NOT_FOUND: { message: "Support ticket not found.", status: 404 },
      TICKET_CLOSED: { message: "Resolved or closed tickets cannot receive a reply. Reopen the ticket first.", status: 409 },
      TICKET_CHANGED: { message: "Ticket changed. Refresh and retry.", status: 409 },
    };
    const known = errors[reason];
    if (!known) console.error("Admin support action failed:", error);
    return NextResponse.json({ error: known?.message || "Unable to update support ticket." }, { status: known?.status || 500 });
  }
}
