import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { badRequest, requireOwner, slugify } from "@/lib/admin-api";
import { collectionSchema, RESERVED_COLLECTION_SLUGS } from "@/lib/content-admin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("error" in auth) return auth.error;
  const collections = await db.collection.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, description: true, imageUrl: true, isActive: true, isExclusive: true, sortOrder: true,
      products: { orderBy: { sortOrder: "asc" }, select: { product: { select: { id: true, title: true, slug: true, status: true, price: true } } } } },
  });
  return NextResponse.json({ collections: collections.map((c) => ({ ...c, products: c.products.map(({ product }) => ({ ...product, price: product.price.toString() })) })) });
}

export async function POST(request: NextRequest) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const parsed = collectionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Check the collection details.");
  const d = parsed.data;
  const slug = slugify(d.name);
  if (!slug || RESERVED_COLLECTION_SLUGS.includes(slug)) return badRequest("Choose another name; this one is reserved or empty.");
  if (await db.collection.findUnique({ where: { slug }, select: { id: true } })) return badRequest("A collection with this name already exists.", 409);
  const ids = [...new Set(d.productIds)];
  const created = await db.collection.create({
    data: { name: d.name, slug, description: d.description || null, imageUrl: d.imageUrl || null, isActive: d.isActive, isExclusive: d.isExclusive, sortOrder: d.sortOrder, products: { create: ids.map((productId, index) => ({ productId, sortOrder: index })) } },
    select: { id: true, slug: true },
  });
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "COLLECTION_CREATED", entity: "Collection", entityId: created.id, after: { name: d.name, products: ids.length } } });
  return NextResponse.json({ ok: true, id: created.id, slug: created.slug }, { status: 201 });
}
