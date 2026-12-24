"use server";

import { getOwnerSession } from "@/lib/owner-auth";
import { clearCached } from "@/lib/admin-dashboard-cache";
import { LAZY_SECTIONS, dashboardCacheKey, renderDashboard, type DashboardQuery, type LazySectionId } from "./dashboard-view";

function clean(query: DashboardQuery): DashboardQuery {
  const day = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  return { range: typeof query.range === "string" ? query.range.slice(0, 20) : undefined, from: day(query.from), to: day(query.to) };
}

/** One lower dashboard section, rendered on the server when it scrolls into view. Owner only. */
export async function loadDashboardSection(id: string, query: DashboardQuery) {
  if (!(LAZY_SECTIONS as readonly string[]).includes(id)) return null;
  return renderDashboard(clean(query), id as LazySectionId);
}

/** Refresh: forget the stored figures for this period so the sections on screen read fresh data. */
export async function refreshDashboardData(query: DashboardQuery) {
  if (!(await getOwnerSession())) return false;
  clearCached(dashboardCacheKey(clean(query)));
  return true;
}
