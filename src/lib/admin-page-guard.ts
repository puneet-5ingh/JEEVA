import { redirect } from "next/navigation";
import { getAdminSession, type AdminActor } from "@/lib/owner-auth";
import { hasPermission, type Permission } from "@/lib/permissions";

/**
 * Server-component guard for admin pages opened to staff. Redirects to login
 * when signed out, and to the staff home when the permission is missing.
 */
export async function requirePagePermission(permission: Permission, next: string): Promise<AdminActor> {
  const actor = await getAdminSession();
  if (!actor) redirect(`/admin/login?next=${encodeURIComponent(next)}`);
  if (!hasPermission(actor.role, actor.permissions, permission)) redirect("/admin/staff-home?denied=1");
  return actor;
}
