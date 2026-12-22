import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { badRequest, requireOwner } from "@/lib/admin-api";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("answer"), answer: z.string().trim().min(2, "Write an answer.").max(1000) }),
  z.object({ action: z.literal("hide") }),
  z.object({ action: z.literal("restore") }),
]);

/** Owner answers a question as JEEVA, hides an abusive one, or restores it. */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid request.");
  const { id } = await context.params;
  const question = await db.customerQuestion.findUnique({ where: { id }, select: { id: true, status: true, answer: true, userId: true, product: { select: { title: true, slug: true } } } });
  if (!question) return badRequest("Question not found.", 404);
  const now = new Date();
  const input = parsed.data;
  await db.$transaction(async (tx) => {
    if (input.action === "answer") {
      await tx.customerQuestion.update({ where: { id }, data: { answer: input.answer, status: "ANSWERED", answeredAt: now, answeredById: auth.owner.id } });
      if (question.userId && question.status === "OPEN") {
        await tx.notification.create({ data: { audience: "USER", userId: question.userId, channel: "IN_APP", type: "QUESTION_ANSWERED", title: "Your question was answered", body: `About ${question.product.title}.`, status: "SENT", sentAt: now, data: { productSlug: question.product.slug } } });
      }
    } else if (input.action === "hide") {
      await tx.customerQuestion.update({ where: { id }, data: { status: "HIDDEN" } });
    } else {
      await tx.customerQuestion.update({ where: { id }, data: { status: question.answer ? "ANSWERED" : "OPEN" } });
    }
    await tx.auditLog.create({ data: { actorId: auth.owner.id, action: `QUESTION_${input.action.toUpperCase()}`, entity: "CustomerQuestion", entityId: id, before: { status: question.status } } });
  });
  return NextResponse.json({ ok: true });
}
