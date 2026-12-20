import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { isSameOriginRequest } from "@/lib/request-origin";
import { rateLimit, clientKey } from "@/lib/rate-limit";
import { AUTOMATION_KEYS, AUTOMATION_META, loadRules, previewRule, runOrderAutomations } from "@/lib/order-automation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z.object({
  key: z.enum(AUTOMATION_KEYS),
  enabled: z.boolean().optional(),
  thresholdHours: z.number().int().min(1).max(720).nullable().optional(),
});

async function requireOwner(request: NextRequest) {
  if (!isSameOriginRequest(request)) return { error: NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 }) };
  const owner = await getOwnerSession();
  if (!owner) return { error: NextResponse.json({ error: "Owner sign-in required." }, { status: 401 }) };
  return { owner };
}

export async function GET() {
  const owner = await getOwnerSession();
  if (!owner) return NextResponse.json({ error: "Owner sign-in required." }, { status: 401 });
  const rules = await loadRules();
  const previews = await Promise.all(rules.map((rule) => previewRule(rule)));
  return NextResponse.json({ rules, previews }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest) {
  const guard = await requireOwner(request);
  if (guard.error) return guard.error;
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Invalid automation update." }, { status: 400 });

  const { key, enabled, thresholdHours } = parsed.data;
  const meta = AUTOMATION_META[key];
  const before = await db.orderAutomationRule.findUnique({ where: { key } });
  const nextThreshold = thresholdHours === undefined
    ? before?.thresholdHours ?? meta.defaultThresholdHours
    : thresholdHours;
  if (thresholdHours !== undefined && !meta.hasThreshold) {
    return NextResponse.json({ error: "This automation has no time limit." }, { status: 400 });
  }

  const saved = await db.orderAutomationRule.upsert({
    where: { key },
    create: {
      key,
      enabled: enabled ?? false,
      thresholdHours: nextThreshold,
      updatedBy: guard.owner.id,
    },
    update: {
      ...(enabled !== undefined ? { enabled } : {}),
      ...(thresholdHours !== undefined ? { thresholdHours } : {}),
      updatedBy: guard.owner.id,
    },
  });

  await db.auditLog.create({
    data: {
      actorId: guard.owner.id,
      action: "ORDER_AUTOMATION_RULE_UPDATED",
      entity: "OrderAutomationRule",
      entityId: key,
      before: before ? { enabled: before.enabled, thresholdHours: before.thresholdHours } : undefined,
      after: { enabled: saved.enabled, thresholdHours: saved.thresholdHours },
    },
  });
  return NextResponse.json({ success: true, rule: { key, enabled: saved.enabled, thresholdHours: saved.thresholdHours } });
}

export async function POST(request: NextRequest) {
  const guard = await requireOwner(request);
  if (guard.error) return guard.error;
  const limit = rateLimit(`order-automation-run:${guard.owner.id}:${clientKey(request)}`, 6, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: `Please wait ${limit.retryAfterSeconds} seconds before running again.` }, { status: 429 });
  }
  const results = await runOrderAutomations("owner", guard.owner.id);
  return NextResponse.json({ success: true, results, ranAt: new Date().toISOString() });
}
