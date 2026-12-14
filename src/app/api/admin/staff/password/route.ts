import { compare, hash } from "bcryptjs";
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getAdminSession, hashSessionToken, OWNER_COOKIE } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(12, "New password must be at least 12 characters.").max(72),
});

/**
 * Any signed-in admin (owner or staff) changes their OWN password.
 * Requires the current password; signs out all other sessions.
 */
export async function POST(request: NextRequest) {
  const actor = await getAdminSession();
  if (!actor) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return NextResponse.json({ error: "Choose a password different from the current one." }, { status: 400 });
  }

  const user = await db.user.findUnique({ where: { id: actor.id }, select: { passwordHash: true } });
  if (!user?.passwordHash || !(await compare(parsed.data.currentPassword, user.passwordHash))) {
    return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
  }

  const token = (await cookies()).get(OWNER_COOKIE)?.value;
  const currentHash = token ? hashSessionToken(token) : "";
  await db.$transaction([
    db.user.update({ where: { id: actor.id }, data: { passwordHash: await hash(parsed.data.newPassword, 12), failedLoginCount: 0, lockedUntil: null } }),
    db.session.deleteMany({ where: { userId: actor.id, NOT: { sessionToken: currentHash } } }),
    db.auditLog.create({ data: { actorId: actor.id, action: "ADMIN_PASSWORD_CHANGED", entity: "User", entityId: actor.id } }),
  ]);
  return NextResponse.json({ ok: true, message: "Password changed. Other devices were signed out." });
}
