import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { parseSettlementCsv, reconcileSettlement } from "@/lib/settlements/razorpay";
import { loadLedgerForSettlement } from "@/lib/settlements/load";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  csv: z.string().min(10).max(2_000_000),
  periodFrom: z.string().datetime(),
  periodTo: z.string().datetime(),
});

/** Owner-only. The file is processed in memory and not stored. */
export async function POST(request: NextRequest) {
  if (!await getOwnerSession()) return NextResponse.json({ error: "Owner sign-in required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Upload a CSV file and choose the period." }, { status: 400 });

  const period = { from: new Date(parsed.data.periodFrom), to: new Date(parsed.data.periodTo) };
  if (period.from > period.to) return NextResponse.json({ error: "The period start must be before the end." }, { status: 400 });

  const { rows, errors } = parseSettlementCsv(parsed.data.csv);
  if (rows.length === 0) return NextResponse.json({ error: errors[0] ?? "No rows could be read.", parseErrors: errors }, { status: 422 });

  const ledger = await loadLedgerForSettlement(rows.map((r) => r.paymentId), period);
  const { findings, summary } = reconcileSettlement(rows, ledger, period);
  return NextResponse.json({ summary, findings, parseErrors: errors });
}
