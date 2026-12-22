import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { badRequest, requireOwner } from "@/lib/admin-api";
import { faqSchema } from "@/lib/content-admin";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const parsed = faqSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Check the FAQ.");
  await db.faq.update({ where: { id }, data: parsed.data });
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "FAQ_UPDATED", entity: "Faq", entityId: id, after: { question: parsed.data.question, isActive: parsed.data.isActive } } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest, context: Context) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const removed = await db.faq.delete({ where: { id }, select: { question: true } }).catch(() => null);
  if (!removed) return badRequest("FAQ not found.", 404);
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "FAQ_DELETED", entity: "Faq", entityId: id, before: { question: removed.question } } });
  return NextResponse.json({ ok: true });
}
