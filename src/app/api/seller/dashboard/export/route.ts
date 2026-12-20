import { NextRequest, NextResponse } from "next/server";
import { requireActiveSeller } from "@/lib/seller-fulfilment";
import { loadSellerDashboard, RANGE_OPTIONS } from "@/lib/seller-dashboard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// CSV of the dashboard figures for the selected period. Only this seller's numbers.
export async function GET(request: NextRequest) {
  const session = await requireActiveSeller();
  if ("error" in session) return session.error;
  const requested = Number(request.nextUrl.searchParams.get("range"));
  const days = (RANGE_OPTIONS as readonly number[]).includes(requested) ? requested : 30;
  const data = await loadSellerDashboard(session.seller.id, days);
  const k = data.kpis;
  const rows: [string, string | number][] = [
    ["Period (days)", days],
    ["Total sales (INR)", k.totalSales],
    ["Today's sales (INR)", k.todaySales],
    ["Total orders", k.totalOrders],
    ["Pending orders", k.pending],
    ["Processing orders", k.processing],
    ["Shipped orders", k.shipped],
    ["Delivered orders", k.delivered],
    ["Cancelled orders", k.cancelled],
    ["Return requests", k.returns],
    ["Total earnings (INR)", k.totalEarnings],
    ["Pending payout (INR)", k.pendingPayout],
    ["Available balance (INR)", k.availableBalance],
    ["Low stock products", k.lowStock],
    ["Account health score", data.health.score],
  ];
  const csv = ["Metric,Value", ...rows.map(([name, value]) => `"${name}",${value}`)].join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="seller-dashboard-${days}-days.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
