import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { badRequest, requireOwner } from "@/lib/admin-api";
import { bannerSchema, parseOptionalDate } from "@/lib/content-admin";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const parsed = bannerSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Check the banner details.");
  const d = parsed.data;
  const startsAt = parseOptionalDate(d.startsAt);
  const endsAt = parseOptionalDate(d.endsAt);
  if (startsAt && endsAt && endsAt <= startsAt) return badRequest("The banner must end after it starts.");
  await db.banner.update({ where: { id }, data: { title: d.title, subtitle: d.subtitle || null, imageUrl: d.imageUrl, linkUrl: d.linkUrl || null, ctaLabel: d.ctaLabel || null, placement: d.placement, sortOrder: d.sortOrder, isActive: d.isActive, startsAt, endsAt } });
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "BANNER_UPDATED", entity: "Banner", entityId: id, after: { title: d.title, isActive: d.isActive } } });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest, context: Context) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const { id } = await context.params;
  const removed = await db.banner.delete({ where: { id }, select: { title: true } }).catch(() => null);
  if (!removed) return badRequest("Banner not found.", 404);
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "BANNER_DELETED", entity: "Banner", entityId: id, before: { title: removed.title } } });
  return NextResponse.json({ ok: true });
}
