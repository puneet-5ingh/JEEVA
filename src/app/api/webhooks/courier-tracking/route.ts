import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { secretsMatch } from "@/lib/request-origin";
import { pick, pickString } from "@/lib/fulfilment/shiprocket-payload";
import { applyTrackingEvent } from "@/lib/fulfilment/tracking";
import { trackingEventKey } from "@/lib/fulfilment/tracking-status";
import { parseProviderDate } from "@/lib/fulfilment/tracking-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 64 * 1024;

function reply(body: Record<string, unknown>, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** The newest scan in the payload (Shiprocket may order scans either way). */
function latestScan(payload: unknown): { at: Date | null; location: string | null; activity: string | null } {
  const scans = pick(payload, "scans");
  let best: { at: Date | null; location: string | null; activity: string | null } = { at: null, location: null, activity: null };
  if (Array.isArray(scans)) {
    for (const scan of scans) {
      const at = parseProviderDate(pickString(scan, "date"));
      if (at && (!best.at || at > best.at)) {
        best = { at, location: pickString(scan, "location"), activity: pickString(scan, "activity") };
      }
    }
  }
  return best;
}

/**
 * Courier tracking webhook (Shiprocket).
 * The path deliberately avoids the words "shiprocket"/"sr"/"kr", which the
 * Shiprocket panel rejects in webhook URLs.
 * Configure in Shiprocket → Settings → API → Webhooks:
 *   URL:   https://<your-domain>/api/webhooks/courier-tracking
 *   Token: value of SHIPROCKET_WEBHOOK_TOKEN (Shiprocket sends it as x-api-key)
 *
 * Idempotent under retries: WebhookEvent(provider,eventId) and
 * ShipmentEvent(shipmentId,providerEventKey) are unique, and the event key
 * matches the scheduled sync's key so the same scan is never applied twice.
 */
export async function POST(request: NextRequest) {
  const expected = process.env.SHIPROCKET_WEBHOOK_TOKEN?.trim();
  if (!expected) return reply({ ok: false, error: "Webhook not configured." }, 503);
  if (!secretsMatch(request.headers.get("x-api-key")?.trim(), expected)) {
    return reply({ ok: false, error: "Unauthorized." }, 401);
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return reply({ ok: false, error: "Payload too large." }, 413);
  let payload: unknown;
  try {
    payload = JSON.parse(raw);
  } catch {
    return reply({ ok: false, error: "Invalid JSON." }, 400);
  }

  const awb = pickString(payload, "awb");
  const label =
    pickString(payload, "shipment_status") ??
    pickString(payload, "current_status") ??
    pickString(payload, "status");
  const scan = latestScan(payload);
  const at = parseProviderDate(pickString(payload, "current_timestamp")) ?? scan.at;
  const etd = parseProviderDate(pickString(payload, "etd"));

  // Stable across Shiprocket retries even when no timestamp parses: hash the raw body.
  const eventId = at && awb && label
    ? createHash("sha256").update(`${awb}|${trackingEventKey(label, at)}`).digest("hex")
    : createHash("sha256").update(raw).digest("hex");

  let webhookRowId: string | null = null;
  try {
    const row = await db.webhookEvent.create({
      data: { provider: "shiprocket", eventId, type: (label ?? "unknown").slice(0, 120), payload: payload as Prisma.InputJsonValue },
      select: { id: true },
    });
    webhookRowId = row.id;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const existing = await db.webhookEvent.findUnique({
        where: { provider_eventId: { provider: "shiprocket", eventId } },
        select: { id: true, processedAt: true },
      });
      if (existing?.processedAt) return reply({ ok: true, duplicate: true });
      webhookRowId = existing?.id ?? null; // Previous attempt failed: process again.
    } else {
      console.error("Courier webhook store failed:", error);
      return reply({ ok: false, error: "Temporary error." }, 500);
    }
  }

  const finish = (error: string | null) =>
    webhookRowId
      ? db.webhookEvent.update({ where: { id: webhookRowId }, data: { processedAt: new Date(), error } })
      : Promise.resolve(null);

  // Retrying cannot fix these: store for owner review and acknowledge.
  if (!awb || !label) {
    await finish("Missing awb or status; stored for review.");
    return reply({ ok: true, ignored: "missing awb or status" });
  }
  if (!at) {
    await finish("No parseable event timestamp; stored for review (scheduled sync will reconcile).");
    return reply({ ok: true, ignored: "no timestamp" });
  }

  const shipment = await db.shipment.findUnique({ where: { trackingNumber: awb }, select: { id: true } });
  if (!shipment) {
    await finish(`No JEEVA parcel with AWB ${awb}.`);
    return reply({ ok: true, ignored: "unknown awb" });
  }

  try {
    const outcome = await db.$transaction(
      (tx) =>
        applyTrackingEvent(tx, {
          shipmentId: shipment.id,
          providerStatusLabel: label,
          occurredAt: at,
          location: scan.location ?? pickString(payload, "location"),
          note: scan.activity ?? pickString(payload, "remark"),
          etd,
          providerEventKey: trackingEventKey(label, at),
          source: "shiprocket-webhook",
        }),
      { isolationLevel: "Serializable", maxWait: 10000, timeout: 20000 },
    );
    await finish(null);
    return reply({ ok: true, outcome: outcome.result });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Processing failed";
    if (webhookRowId) {
      await db.webhookEvent.update({ where: { id: webhookRowId }, data: { error: message.slice(0, 500) } }).catch(() => undefined);
    }
    console.error("Courier webhook processing failed:", error);
    // 500 so Shiprocket retries; the retry is deduplicated.
    return reply({ ok: false, error: "Temporary error." }, 500);
  }
}
