import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { badRequest, requireOwner } from "@/lib/admin-api";
import { bannerSchema, parseOptionalDate } from "@/lib/content-admin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireOwner(request);
  if ("error" in auth) return auth.error;
  const banners = await db.banner.findMany({ orderBy: [{ placement: "asc" }, { sortOrder: "asc" }] });
  return NextResponse.json({ banners });
}

export async function POST(request: NextRequest) {
  const auth = await requireOwner(request, true);
  if ("error" in auth) return auth.error;
  const parsed = bannerSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Check the banner details.");
  const d = parsed.data;
  const startsAt = parseOptionalDate(d.startsAt);
  const endsAt = parseOptionalDate(d.endsAt);
  if (startsAt && endsAt && endsAt <= startsAt) return badRequest("The banner must end after it starts.");
  const banner = await db.banner.create({ data: { title: d.title, subtitle: d.subtitle || null, imageUrl: d.imageUrl, linkUrl: d.linkUrl || null, ctaLabel: d.ctaLabel || null, placement: d.placement, sortOrder: d.sortOrder, isActive: d.isActive, startsAt, endsAt }, select: { id: true } });
  await db.auditLog.create({ data: { actorId: auth.owner.id, action: "BANNER_CREATED", entity: "Banner", entityId: banner.id, after: { title: d.title, placement: d.placement } } });
  return NextResponse.json({ ok: true, id: banner.id }, { status: 201 });
}
