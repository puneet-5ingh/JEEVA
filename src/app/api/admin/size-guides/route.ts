import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { badRequest, requireOwner } from "@/lib/admin-api";
import { readSizeTable, sizeGuideSchema } from "@/lib/content-admin";

export const dynamic = "force-dynamic";

/** Every category with its size guide (if any). One guide per category, shown on its product pages. */
export async function GET(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("error" in auth) return auth.error;
  const categories = await db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, isActive: true, parentId: true, sizeGuide: true } });
  return NextResponse.json({
    categories: categories.map((c) => ({ id: c.id, name: c.name, isActive: c.isActive, parentId: c.parentId, guide: c.sizeGuide ? { title: c.sizeGuide.title, unit: c.sizeGuide.unit, table: readSizeTable(c.sizeGuide.table) } : null })),
  });
}

export async function PUT(request: NextRequest) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const parsed = sizeGuideSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Check the size guide.");
  const d = parsed.data;
  const width = d.columns.length;
  const rows = d.rows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? "")).filter((r) => r.some((cell) => cell !== ""));
  if (!rows.length) return badRequest("Add at least one row with values.");
  if (!(await db.category.findUnique({ where: { id: d.categoryId }, select: { id: true } }))) return badRequest("Category not found.", 404);
  const table = { columns: d.columns, rows };
  await db.sizeGuide.upsert({ where: { categoryId: d.categoryId }, create: { categoryId: d.categoryId, title: d.title, unit: d.unit, table }, update: { title: d.title, unit: d.unit, table } });
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "SIZE_GUIDE_SAVED", entity: "SizeGuide", entityId: d.categoryId, after: { title: d.title, rows: rows.length } } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const categoryId = request.nextUrl.searchParams.get("categoryId") ?? "";
  const removed = await db.sizeGuide.deleteMany({ where: { categoryId } });
  if (!removed.count) return badRequest("No size guide for this category.", 404);
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "SIZE_GUIDE_DELETED", entity: "SizeGuide", entityId: categoryId } });
  return NextResponse.json({ ok: true });
}
