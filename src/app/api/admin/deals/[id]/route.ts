import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { badRequest, requireOwner } from "@/lib/admin-api";
import { dealSchema } from "@/lib/deals-admin";

type Context = { params: Promise<{ id: string }> };

/** Edit a deal, pause it, or end it now. Orders already placed keep the price they were charged. */
export async function PATCH(request: NextRequest, context: Context) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const body = await request.json().catch(() => null);
  const existing = await db.flashSale.findUnique({ where: { id }, select: { id: true, name: true, isActive: true, startsAt: true, endsAt: true } });
  if (!existing) return badRequest("Deal not found.", 404);

  if (body && typeof body === "object" && "action" in body) {
    const action = (body as { action?: string }).action;
    if (action !== "pause" && action !== "resume" && action !== "end") return badRequest("Unknown action.");
    const data = action === "pause" ? { isActive: false } : action === "resume" ? { isActive: true } : { endsAt: new Date() };
    await db.$transaction([
      db.flashSale.update({ where: { id }, data }),
      db.auditLog.create({ data: { actorId: auth.owner.id, action: `DEAL_${action.toUpperCase()}`, entity: "FlashSale", entityId: id, before: { isActive: existing.isActive, endsAt: existing.endsAt } } }),
    ]);
    return NextResponse.json({ ok: true });
  }

  const parsed = dealSchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Check the deal details.");
  const data = parsed.data;
  if (data.endsAt <= data.startsAt) return badRequest("The deal must end after it starts.");
  const ids = [...new Set(data.productIds)];
  const found = await db.product.count({ where: { id: { in: ids }, deletedAt: null } });
  if (found !== ids.length) return badRequest("One of the products no longer exists.");
  await db.$transaction(async (tx) => {
    await tx.flashSale.update({ where: { id }, data: { name: data.name, discountPercent: data.discountPercent.toFixed(2), startsAt: data.startsAt, endsAt: data.endsAt, isActive: data.isActive } });
    await tx.flashSaleProduct.deleteMany({ where: { flashSaleId: id, productId: { notIn: ids } } });
    await tx.flashSaleProduct.createMany({ data: ids.map((productId) => ({ flashSaleId: id, productId })), skipDuplicates: true });
    await tx.auditLog.create({ data: { actorId: auth.owner.id, action: "DEAL_UPDATED", entity: "FlashSale", entityId: id, before: { name: existing.name, startsAt: existing.startsAt, endsAt: existing.endsAt }, after: { name: data.name, discountPercent: data.discountPercent, startsAt: data.startsAt, endsAt: data.endsAt, products: ids.length } } });
  });
  return NextResponse.json({ ok: true });
}

/** Only a deal that has not started can be deleted; a started deal is ended instead, so its history stays. */
export async function DELETE(request: NextRequest, context: Context) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const existing = await db.flashSale.findUnique({ where: { id }, select: { startsAt: true, name: true } });
  if (!existing) return badRequest("Deal not found.", 404);
  if (existing.startsAt <= new Date()) return badRequest("This deal has already started. Use End now instead.", 409);
  await db.$transaction([
    db.flashSale.delete({ where: { id } }),
    db.auditLog.create({ data: { actorId: auth.owner.id, action: "DEAL_DELETED", entity: "FlashSale", entityId: id, before: { name: existing.name } } }),
  ]);
  return NextResponse.json({ ok: true });
}
