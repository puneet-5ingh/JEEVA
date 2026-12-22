import { redirect } from "next/navigation";
import { getOwnerSession } from "@/lib/owner-auth";
import IntegrationReadinessClient from "@/components/admin/IntegrationReadinessClient";

export const metadata = { title: "Integrations" };

export const dynamic = "force-dynamic";
export default async function IntegrationsPage() {
  if (!await getOwnerSession()) redirect("/admin/login?next=%2Fadmin%2Fintegrations");
  return <IntegrationReadinessClient />;
}
