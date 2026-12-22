import {redirect} from"next/navigation";import{getOwnerSession}from"@/lib/owner-auth";import AdminProfileClient from"@/components/admin/AdminProfileClient";

export const metadata = { title: "My profile" };
export const dynamic="force-dynamic";
export default async function AdminProfilePage(){const owner=await getOwnerSession();if(!owner)redirect("/admin/login?next=%2Fadmin%2Fprofile");return <AdminProfileClient initialName={owner.name||""} email={owner.email} role="SUPER_ADMIN"/>}
