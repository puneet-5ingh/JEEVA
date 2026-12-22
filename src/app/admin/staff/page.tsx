import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { PERMISSIONS } from "@/lib/permissions";
import StaffManager from "@/components/admin/StaffManager";

export const metadata = { title: "Staff & roles" };

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Fstaff");
  const [roles, staff] = await Promise.all([
    db.adminRole.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { users: true } } } }),
    db.user.findMany({ where: { role: "ADMIN" }, orderBy: { createdAt: "desc" }, select: { id: true, name: true, email: true, adminRoleId: true, isActive: true } }),
  ]);
  return (
    <StaffManager
      catalogue={{ ...PERMISSIONS }}
      roles={roles.map((r) => ({ id: r.id, name: r.name, permissions: r.permissions, members: r._count.users }))}
      staff={staff.map((s) => ({ id: s.id, name: s.name, email: s.email, roleId: s.adminRoleId, active: s.isActive }))}
    />
  );
}
