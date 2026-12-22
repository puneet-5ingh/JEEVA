import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { badRequest, requireOwner, slugify } from "@/lib/admin-api";

type Context = { params: Promise<{ id: string }> };
const schema = z.object({
  name: z.string().trim().min(2).max(80),
  logoUrl: z.string().trim().url("Logo must be a full https link.").max(500).optional().or(z.literal("")),
  isFeatured: z.boolean(),
});

export async function PATCH(request: NextRequest, context: Context) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Check the brand details.");
  const slug = slugify(parsed.data.name);
  const clash = await db.brand.findFirst({ where: { id: { not: id }, OR: [{ slug }, { name: { equals: parsed.data.name, mode: "insensitive" } }] }, select: { id: true } });
  if (clash) return badRequest("Another brand already uses this name.", 409);
  await db.brand.update({ where: { id }, data: { name: parsed.data.name, slug, logoUrl: parsed.data.logoUrl || null, isFeatured: parsed.data.isFeatured } });
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "BRAND_UPDATED", entity: "Brand", entityId: id, after: parsed.data } });
  return NextResponse.json({ ok: true });
}

/** A brand still used by a product cannot be deleted; move those products to another brand first. */
export async function DELETE(request: NextRequest, context: Context) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const used = await db.product.count({ where: { brandId: id } });
  if (used) return badRequest(`This brand is used by ${used} product${used > 1 ? "s" : ""}. Change their brand first.`, 409);
  const brand = await db.brand.delete({ where: { id }, select: { name: true } }).catch(() => null);
  if (!brand) return badRequest("Brand not found.", 404);
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "BRAND_DELETED", entity: "Brand", entityId: id, before: { name: brand.name } } });
  return NextResponse.json({ ok: true });
}
