import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { badRequest, requireOwner } from "@/lib/admin-api";
import { faqSchema } from "@/lib/content-admin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("error" in auth) return auth.error;
  return NextResponse.json({ faqs: await db.faq.findMany({ orderBy: [{ sortOrder: "asc" }, { question: "asc" }] }) });
}

export async function POST(request: NextRequest) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const parsed = faqSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Check the FAQ.");
  const faq = await db.faq.create({ data: parsed.data, select: { id: true } });
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "FAQ_CREATED", entity: "Faq", entityId: faq.id, after: { question: parsed.data.question } } });
  return NextResponse.json({ ok: true, id: faq.id }, { status: 201 });
}
