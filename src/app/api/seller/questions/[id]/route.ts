import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActiveSeller } from "@/lib/seller-fulfilment";
import { isSameOriginRequest } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("answer"), answer: z.string().trim().min(2).max(1000) }),
  z.object({ action: z.literal("hide") }),
]);

// Sellers can answer or hide questions only on their own products.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const auth = await requireActiveSeller();
  if ("error" in auth) return auth.error;
  const { id } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const scope = { id, product: { sellerId: auth.seller.id } };
  const result =
    parsed.data.action === "answer"
      ? await db.customerQuestion.updateMany({
          where: scope,
          data: { answer: parsed.data.answer, status: "ANSWERED", answeredAt: new Date(), answeredById: auth.customer.id, sellerId: auth.seller.id },
        })
      : await db.customerQuestion.updateMany({ where: scope, data: { status: "HIDDEN" } });
  if (!result.count) return NextResponse.json({ error: "Question not found." }, { status: 404 });
  return NextResponse.json({ ok: true });
}
