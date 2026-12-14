import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getOwnerSession, OWNER_COOKIE, hashSessionToken } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";

export const runtime = "nodejs";

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const { id } = await context.params;
  if (!id || id.length > 100) return NextResponse.json({ error: "Invalid session." }, { status: 400 });

  const cookieStore = await cookies();
  const token = cookieStore.get(OWNER_COOKIE)?.value;
  const current = token ? await db.session.findUnique({ where: { sessionToken: hashSessionToken(token) }, select: { id: true } }) : null;
  if (!current) return NextResponse.json({ error: "Current session could not be verified." }, { status: 401 });
  if (current.id === id) return NextResponse.json({ error: "You cannot revoke the session you are currently using." }, { status: 400 });

  const target = await db.session.findFirst({
    where: { id, expires: { gt: new Date() }, user: { role: { in: ["ADMIN", "SUPER_ADMIN"] } } },
    select: { id: true, userId: true, user: { select: { email: true } } },
  });
  if (!target) return NextResponse.json({ error: "Active admin session not found." }, { status: 404 });

  await db.$transaction(async (tx) => {
    await tx.session.delete({ where: { id: target.id } });
    await tx.auditLog.create({
      data: {
        actorId: owner.id,
        action: "ADMIN_SESSION_REVOKED",
        entity: "Session",
        entityId: target.id,
        before: { userId: target.userId, email: target.user.email },
        after: { revoked: true },
      },
    });
  });

  return NextResponse.json({ success: true });
}
