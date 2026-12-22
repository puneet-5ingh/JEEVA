import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { badRequest, requireOwner, slugify } from "@/lib/admin-api";
import { collectionSchema, RESERVED_COLLECTION_SLUGS } from "@/lib/content-admin";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const parsed = collectionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Check the collection details.");
  const d = parsed.data;
  const slug = slugify(d.name);
  if (!slug || RESERVED_COLLECTION_SLUGS.includes(slug)) return badRequest("Choose another name; this one is reserved or empty.");
  if (await db.collection.findFirst({ where: { slug, id: { not: id } }, select: { id: true } })) return badRequest("Another collection uses this name.", 409);
  const ids = [...new Set(d.productIds)];
  await db.$transaction(async (tx) => {
    await tx.collection.update({ where: { id }, data: { name: d.name, slug, description: d.description || null, imageUrl: d.imageUrl || null, isActive: d.isActive, isExclusive: d.isExclusive, sortOrder: d.sortOrder } });
    await tx.collectionProduct.deleteMany({ where: { collectionId: id } });
    if (ids.length) await tx.collectionProduct.createMany({ data: ids.map((productId, index) => ({ collectionId: id, productId, sortOrder: index })) });
    await tx.auditLog.create({ data: { actorId: auth.owner.id, action: "COLLECTION_UPDATED", entity: "Collection", entityId: id, after: { name: d.name, products: ids.length, isActive: d.isActive } } });
  });
  return NextResponse.json({ ok: true, slug });
}

export async function DELETE(request: NextRequest, context: Context) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const removed = await db.collection.delete({ where: { id }, select: { name: true } }).catch(() => null);
  if (!removed) return badRequest("Collection not found.", 404);
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "COLLECTION_DELETED", entity: "Collection", entityId: id, before: { name: removed.name } } });
  return NextResponse.json({ ok: true });
}
