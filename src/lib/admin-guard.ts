import { NextResponse } from "next/server";
import { getAdminSession, type AdminActor } from "@/lib/owner-auth";
import { hasPermission, type Permission } from "@/lib/permissions";

/**
 * Route-handler guard for endpoints opened to staff. Returns the actor or a
 * ready-to-return error response (401 not signed in, 403 missing permission).
 */
export async function requireAdminPermission(
  permission: Permission,
): Promise<{ actor: AdminActor; error?: never } | { actor?: never; error: NextResponse }> {
  const actor = await getAdminSession();
  if (!actor) return { error: NextResponse.json({ ok: false, error: "Admin authentication required." }, { status: 401 }) };
  if (!hasPermission(actor.role, actor.permissions, permission)) {
    return { error: NextResponse.json({ ok: false, error: "You do not have permission for this action." }, { status: 403 }) };
  }
  return { actor };
}
