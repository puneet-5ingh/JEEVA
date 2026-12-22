import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { recomputeProductRating } from "@/lib/reviews";

export const runtime = "nodejs";

const schema = z.object({ action: z.enum(["publish", "hide"]) });

/** Publish or hide a review, then refresh the product's rating. */
export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { id } = await context.params;
  const review = await db.review.findUnique({ where: { id }, select: { id: true, status: true, productId: true } });
  if (!review) return NextResponse.json({ error: "Review not found." }, { status: 404 });
  const next = parsed.data.action === "publish" ? "PUBLISHED" : "HIDDEN";
  await db.$transaction(async (tx) => {
    await tx.review.update({ where: { id }, data: { status: next } });
    await recomputeProductRating(tx, review.productId);
    await tx.auditLog.create({ data: { actorId: owner.id, action: next === "PUBLISHED" ? "REVIEW_PUBLISHED" : "REVIEW_HIDDEN", entity: "Review", entityId: id, before: { status: review.status }, after: { status: next } } });
  });
  return NextResponse.json({ ok: true, status: next });
}
