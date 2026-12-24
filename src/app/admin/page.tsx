import { renderDashboard } from "./dashboard-view";

export const metadata = { title: { absolute: "Dashboard · JEEVA Admin" } };
export const dynamic = "force-dynamic";

// The first screen renders here; lower sections load on scroll (see dashboard-view and DashboardLazySection).
export default async function OwnerDashboardPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  return renderDashboard(await searchParams, "top");
}
