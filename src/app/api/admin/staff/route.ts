import { hash } from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { isPermission } from "@/lib/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const permissionList = z.array(z.string()).max(20).transform((list) => [...new Set(list.filter(isPermission))]);

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("saveRole"), roleId: z.string().max(100).optional(), name: z.string().trim().min(2).max(60), permissions: permissionList }),
  z.object({
    action: z.literal("createStaff"),
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(254),
    roleId: z.string().min(1).max(100),
    password: z.string().min(12, "Temporary password must be at least 12 characters.").max(72),
  }),
  z.object({ action: z.literal("assignRole"), userId: z.string().min(1).max(100), roleId: z.string().min(1).max(100) }),
  z.object({ action: z.literal("setActive"), userId: z.string().min(1).max(100), active: z.boolean() }),
]);

function fail(message: string, status = 409) {
  return NextResponse.json({ error: message }, { status });
}

/** Owner-only staff and role management. */
export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return fail("Owner authentication required.", 401);
  if (!isSameOriginRequest(request)) return fail("Cross-origin request rejected.", 403);
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Invalid request.", 400);
  const input = parsed.data;

  try {
    if (input.action === "saveRole") {
      const role = input.roleId
        ? await db.adminRole.update({ where: { id: input.roleId }, data: { name: input.name, permissions: input.permissions } })
        : await db.adminRole.create({ data: { name: input.name, permissions: input.permissions } });
      await db.auditLog.create({ data: { actorId: owner.id, action: "STAFF_ROLE_SAVED", entity: "AdminRole", entityId: role.id, after: { name: role.name, permissions: role.permissions } } });
      return NextResponse.json({ ok: true, message: "Role saved." });
    }

    if (input.action === "createStaff") {
      const email = input.email.toLowerCase();
      const role = await db.adminRole.findUnique({ where: { id: input.roleId }, select: { id: true } });
      if (!role) return fail("Role not found.");
      const existing = await db.user.findUnique({ where: { email }, select: { id: true, role: true } });
      if (existing) return fail(existing.role === "CUSTOMER" ? "This email belongs to a customer account. Use a separate work email for staff." : "A staff or owner account with this email already exists.");
      const user = await db.user.create({
        data: { email, name: input.name, role: "ADMIN", adminRoleId: role.id, passwordHash: await hash(input.password, 12), emailVerified: new Date() },
      });
      await db.auditLog.create({ data: { actorId: owner.id, action: "STAFF_CREATED", entity: "User", entityId: user.id, after: { email, roleId: role.id } } });
      return NextResponse.json({ ok: true, message: `Staff account created. Share the temporary password privately; ${input.name} should change it after first sign-in.` });
    }

    if (input.action === "assignRole") {
      const changed = await db.user.updateMany({ where: { id: input.userId, role: "ADMIN" }, data: { adminRoleId: input.roleId } });
      if (changed.count !== 1) return fail("Staff member not found.");
      await db.session.deleteMany({ where: { userId: input.userId } }); // Re-login picks up new permissions.
      await db.auditLog.create({ data: { actorId: owner.id, action: "STAFF_ROLE_ASSIGNED", entity: "User", entityId: input.userId, after: { roleId: input.roleId } } });
      return NextResponse.json({ ok: true, message: "Role assigned. The staff member must sign in again." });
    }

    const changed = await db.user.updateMany({ where: { id: input.userId, role: "ADMIN" }, data: { isActive: input.active } });
    if (changed.count !== 1) return fail("Staff member not found.");
    if (!input.active) await db.session.deleteMany({ where: { userId: input.userId } });
    await db.auditLog.create({ data: { actorId: owner.id, action: input.active ? "STAFF_ACTIVATED" : "STAFF_DEACTIVATED", entity: "User", entityId: input.userId } });
    return NextResponse.json({ ok: true, message: input.active ? "Staff member activated." : "Staff member deactivated and signed out." });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return fail("That name or email is already in use.");
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2025" || error.code === "P2003")) return fail("Role not found.");
    console.error("Staff management failed:", error);
    return fail("Staff action failed. Nothing was changed.", 500);
  }
}
