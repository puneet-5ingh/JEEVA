import { db } from "@/lib/db";
import { shiprocketRaw } from "@/lib/shiprocket";
import { pick, pickString } from "@/lib/fulfilment/shiprocket-payload";
import { applyTrackingEvent, type TrackingOutcome } from "@/lib/fulfilment/tracking";
import { trackingEventKey } from "@/lib/fulfilment/tracking-status";

/**
 * Parse provider timestamps (IST). Accepts "YYYY-MM-DD HH:mm[:ss]",
 * "DD MM YYYY HH:mm:ss" / "DD-MM-YYYY HH:mm:ss" (webhook format) and ISO.
 */
export function parseProviderDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const trimmed = value.trim();
  let iso = trimmed;
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  const dmy = trimmed.match(/^(\d{2})[ \-/](\d{2})[ \-/](\d{4})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (ymd) iso = `${ymd[1]}-${ymd[2]}-${ymd[3]}T${ymd[4]}:${ymd[5]}:${ymd[6] ?? "00"}+05:30`;
  else if (dmy) iso = `${dmy[3]}-${dmy[2]}-${dmy[1]}T${dmy[4]}:${dmy[5]}:${dmy[6] ?? "00"}+05:30`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

export type ProviderActivity = { label: string; at: Date; location: string | null; key: string };

/** Extract scan activities from a Shiprocket track-by-AWB response (oldest first). */
export function extractActivities(data: unknown, awb: string): ProviderActivity[] {
  const roots = [pick(data, "tracking_data"), pick(data, awb, "tracking_data"), pick(data, 0, awb, "tracking_data")];
  const tracking = roots.find((value) => value && typeof value === "object");
  const scans = pick(tracking, "shipment_track_activities");
  const out: ProviderActivity[] = [];
  if (Array.isArray(scans)) {
    for (const scan of scans) {
      const label = pickString(scan, "sr-status-label") ?? pickString(scan, "activity") ?? pickString(scan, "status");
      const at = parseProviderDate(pickString(scan, "date"));
      if (!label || !at) continue;
      out.push({
        label,
        at,
        location: pickString(scan, "location"),
        key: trackingEventKey(label, at),
      });
    }
  }
  // Fallback: the shipment-level current status.
  if (out.length === 0) {
    const label = pickString(tracking, "shipment_track", 0, "current_status");
    const at = parseProviderDate(pickString(tracking, "shipment_track", 0, "updated_time_stamp"));
    if (label && at) out.push({ label, at, location: null, key: trackingEventKey(label, at) });
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

/** Pull latest tracking for one parcel and apply new events in order. */
export async function syncShipmentTracking(shipmentId: string): Promise<{ ok: boolean; message: string; applied: number }> {
  const shipment = await db.shipment.findUnique({ where: { id: shipmentId }, select: { id: true, trackingNumber: true } });
  if (!shipment?.trackingNumber) return { ok: false, message: "No AWB on this parcel yet.", applied: 0 };
  const awb = shipment.trackingNumber;
  const res = await shiprocketRaw(`/courier/track/awb/${encodeURIComponent(awb)}`, { method: "GET" });
  if (!res.ok) {
    // Touch lastSyncedAt so a persistently failing parcel does not starve the queue.
    await db.shipment.update({ where: { id: shipment.id }, data: { lastSyncedAt: new Date() } });
    return { ok: false, message: res.uncertain ? "Shiprocket did not respond. Try again shortly." : `Tracking lookup failed (HTTP ${res.status}).`, applied: 0 };
  }
  const etd = parseProviderDate(pickString(res.data, "tracking_data", "etd"));
  let applied = 0;
  try {
  for (const activity of extractActivities(res.data, awb)) {
    const outcome: TrackingOutcome = await db.$transaction(
      (tx) =>
        applyTrackingEvent(tx, {
          shipmentId: shipment.id,
          providerStatusLabel: activity.label,
          occurredAt: activity.at,
          location: activity.location,
          providerEventKey: activity.key,
          source: "shiprocket-sync",
          etd,
        }),
      { isolationLevel: "Serializable", maxWait: 10000, timeout: 20000 },
    );
    if (outcome.result === "recorded") applied += 1;
  }
  } finally {
    // Always advance lastSyncedAt so one failing parcel cannot starve the queue.
    await db.shipment.update({ where: { id: shipment.id }, data: { lastSyncedAt: new Date() } });
  }
  return { ok: true, message: applied ? `${applied} new tracking event(s) recorded.` : "Tracking is already up to date.", applied };
}

/** Parcels that are with the courier and not finished: candidates for scheduled sync. */
export async function findShipmentsDueForSync(limit = 25) {
  const staleBefore = new Date(Date.now() - 2 * 60 * 60 * 1000);
  return db.shipment.findMany({
    where: {
      trackingNumber: { not: null },
      status: { in: ["CREATED", "PICKED_UP", "IN_TRANSIT", "OUT_FOR_DELIVERY", "NDR", "RTO_INITIATED", "RTO_IN_TRANSIT"] },
      // NOT IN excludes NULLs in SQL, so manually dispatched parcels need the explicit null branch.
      AND: [
        { OR: [{ bookingState: null }, { bookingState: { not: "CANCELLED" } }] },
        { OR: [{ lastSyncedAt: null }, { lastSyncedAt: { lt: staleBefore } }] },
      ],
      order: { isDemo: false },
    },
    select: { id: true },
    orderBy: { lastSyncedAt: { sort: "asc", nulls: "first" } },
    take: limit,
  });
}
