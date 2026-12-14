import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { rupeesToPaise } from "@/lib/finance/cod-remittance";
import { runSupplierAccruals } from "@/lib/finance/supplier-ledger";
import { addLedgerAdjustment, createPayoutDraft, PayoutError, transitionPayout } from "@/lib/finance/supplier-payouts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const amount = z.union([z.string(), z.number()]).transform((value, ctx) => {
  const negative = typeof value === "string" ? value.trim().startsWith("-") : value < 0;
  const paise = rupeesToPaise(typeof value === "string" ? value.trim().replace(/^-/, "") : Math.abs(value));
  if (paise === null) {
    ctx.addIssue({ code: "custom", message: "Enter an amount in rupees with at most 2 decimals." });
    return z.NEVER;
  }
  return negative ? -paise : paise;
});

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("accrue") }),
  z.object({ action: z.literal("draft"), sellerId: z.string().min(1).max(100), amount, note: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal("approve"), payoutId: z.string().min(1).max(100) }),
  z.object({
    action: z.literal("pay"),
    payoutId: z.string().min(1).max(100),
    reference: z.string().trim().min(4).max(80),
    paidOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
      const date = new Date(value + "T12:00:00+05:30");
      // Must be a real calendar date (no 2026-02-31 rollover), not before 2020, not in the future.
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value && value >= "2020-01-01" && date.getTime() <= Date.now() + 86400000;
    }, "Enter a valid payment date (not in the future)."),
    note: z.string().trim().max(300).optional(),
  }),
  z.object({ action: z.literal("cancel"), payoutId: z.string().min(1).max(100), note: z.string().trim().min(3).max(300) }),
  z.object({
    action: z.literal("adjust"),
    sellerId: z.string().min(1).max(100),
    amount,
    reason: z.string().trim().min(5).max(300),
    requestKey: z.string().uuid(),
  }),
]);

/** Owner-only supplier finance actions. */
export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid request." }, { status: 400 });
  const input = parsed.data;
  try {
    switch (input.action) {
      case "accrue": {
        const result = await runSupplierAccruals();
        return NextResponse.json({ ok: true, message: `${result.accrued} item payable(s) recorded.${result.skipped.length ? ` ${result.skipped.length} need attention.` : ""}`, skipped: result.skipped.slice(0, 50) });
      }
      case "draft": {
        const payout = await createPayoutDraft({ sellerId: input.sellerId, amountPaise: input.amount, note: input.note, actorId: owner.id });
        return NextResponse.json({ ok: true, message: "Payout draft created.", id: payout.id });
      }
      case "approve":
      case "pay":
      case "cancel": {
        const result = await transitionPayout({
          payoutId: input.payoutId,
          action: input.action,
          reference: input.action === "pay" ? input.reference : undefined,
          paidOn: input.action === "pay" ? new Date(input.paidOn + "T12:00:00+05:30") : undefined,
          note: "note" in input ? input.note : undefined,
          actorId: owner.id,
        });
        return NextResponse.json({ ok: true, message: `Payout ${result.status.toLowerCase()}.`, ...result });
      }
      case "adjust": {
        await addLedgerAdjustment({ sellerId: input.sellerId, amountPaise: input.amount, reason: input.reason, actorId: owner.id, requestKey: input.requestKey });
        return NextResponse.json({ ok: true, message: "Adjustment recorded." });
      }
    }
  } catch (error) {
    if (error instanceof PayoutError) return NextResponse.json({ error: error.message }, { status: 409 });
    console.error("Supplier finance action failed:", error);
    return NextResponse.json({ error: "Supplier finance action failed. Nothing was saved." }, { status: 500 });
  }
}
