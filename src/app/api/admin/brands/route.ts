import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { badRequest, requireOwner, slugify } from "@/lib/admin-api";

export const dynamic = "force-dynamic";

const schema = z.object({
  name: z.string().trim().min(2, "Brand name is required.").max(80),
  logoUrl: z.string().trim().url("Logo must be a full https link.").max(500).optional().or(z.literal("")),
  isFeatured: z.boolean().default(false),
});

export async function GET(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("error" in auth) return auth.error;
  const brands = await db.brand.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, slug: true, logoUrl: true, isFeatured: true, _count: { select: { products: true } } } });
  return NextResponse.json({ brands: brands.map((b) => ({ ...b, productCount: b._count.products })) });
}

export async function POST(request: NextRequest) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Check the brand details.");
  const slug = slugify(parsed.data.name);
  if (!slug) return badRequest("Use letters or numbers in the brand name.");
  const clash = await db.brand.findFirst({ where: { OR: [{ slug }, { name: { equals: parsed.data.name, mode: "insensitive" } }] }, select: { id: true } });
  if (clash) return badRequest("A brand with this name already exists.", 409);
  const brand = await db.brand.create({ data: { name: parsed.data.name, slug, logoUrl: parsed.data.logoUrl || null, isFeatured: parsed.data.isFeatured }, select: { id: true } });
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "BRAND_CREATED", entity: "Brand", entityId: brand.id, after: { name: parsed.data.name } } });
  return NextResponse.json({ ok: true, id: brand.id }, { status: 201 });
}
