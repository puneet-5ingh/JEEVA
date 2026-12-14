import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { rupeesToPaise } from "@/lib/finance/cod-remittance";
import { listUnremittedCodParcels, recordCodRemittance } from "@/lib/finance/cod-remittance-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const money = z.union([z.string(), z.number()]).transform((value, ctx) => {
  const paise = rupeesToPaise(value);
  if (paise === null) {
    ctx.addIssue({ code: "custom", message: "Enter amounts in rupees with at most 2 decimals." });
    return z.NEVER;
  }
  return paise;
});

const schema = z.object({
  reference: z.string().trim().min(4, "Enter the bank UTR / remittance reference.").max(80),
  remittedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter the remittance date."),
  bankCredit: money,
  evidenceNote: z.string().trim().min(5, "Describe the evidence (e.g. courier remittance report + bank statement line).").max(500),
  lines: z.array(z.object({
    shipmentId: z.string().min(1).max(100),
    collected: money,
    deduction: money.optional(),
    note: z.string().trim().max(300).optional(),
  })).min(1).max(300),
});

export async function GET() {
  if (!(await getOwnerSession())) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  return NextResponse.json({ parcels: await listUnremittedCodParcels() });
}

export async function POST(request: NextRequest) {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner authentication required." }, { status: 401 });
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid remittance." }, { status: 400 });
  const input = parsed.data;
  const remittedAt = new Date(input.remittedAt + "T12:00:00+05:30");
  if (Number.isNaN(remittedAt.getTime()) || remittedAt.getTime() > Date.now() + 86400000) {
    return NextResponse.json({ error: "Remittance date cannot be in the future." }, { status: 400 });
  }
  try {
    const result = await recordCodRemittance({
      actorId: owner.id,
      reference: input.reference,
      remittedAt,
      bankCreditPaise: input.bankCredit,
      evidenceNote: input.evidenceNote,
      lines: input.lines.map((line) => ({ shipmentId: line.shipmentId, collectedPaise: line.collected, deductionPaise: line.deduction ?? 0, note: line.note })),
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to record remittance.";
    const known = !/prisma|database|transaction/i.test(message);
    if (!known) console.error("COD remittance failed:", error);
    return NextResponse.json({ error: known ? message : "Unable to record remittance. Nothing was saved." }, { status: known ? 409 : 500 });
  }
}
