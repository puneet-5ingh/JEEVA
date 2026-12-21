import { db } from "@/lib/db";
import { bookShipment, generateLabel } from "@/lib/fulfilment/booking";
import { isShiprocketConfigured } from "@/lib/shiprocket";

/**
 * Owner controls for courier work that runs when a seller marks an order Ready to ship.
 * - book: book that seller's parcels with Shiprocket (real pickup, can cost money).
 * - label: after a successful booking, create the label the seller downloads.
 * - dailyCap: maximum successful bookings per day. Stored in the rule row's thresholdHours.
 * Everything is OFF by default. Payment confirmation is separate and already automatic.
 */
export const BOOK_KEY = "AUTO_SHIP_BOOK";
export const LABEL_KEY = "AUTO_SHIP_LABEL";
export const DEFAULT_DAILY_CAP = 50;
export const MAX_DAILY_CAP = 500;

const ACTIVITY_ACTIONS = ["SHIP_AUTO_BOOKED", "SHIP_AUTO_BOOK_FAILED", "SHIP_AUTO_LABEL_CREATED", "SHIP_AUTO_LABEL_FAILED"] as const;

export type ShipSettings = {
  book: boolean;
  label: boolean;
  dailyCap: number;
  updatedAt: string | null;
  updatedBy: string | null;
};

export async function loadShipSettings(): Promise<ShipSettings> {
  const rows = await db.orderAutomationRule.findMany({ where: { key: { in: [BOOK_KEY, LABEL_KEY] } } });
  const book = rows.find((row) => row.key === BOOK_KEY);
  const label = rows.find((row) => row.key === LABEL_KEY);
  const latest = [book, label].filter(Boolean).sort((a, b) => (b!.updatedAt.getTime() - a!.updatedAt.getTime()))[0];
  return {
    book: book?.enabled ?? false,
    label: label?.enabled ?? false,
    dailyCap: book?.thresholdHours ?? DEFAULT_DAILY_CAP,
    updatedAt: latest ? latest.updatedAt.toISOString() : null,
    updatedBy: latest?.updatedBy ?? null,
  };
}

export async function saveShipSettings(patch: { book?: boolean; label?: boolean; dailyCap?: number }, ownerId: string) {
  const before = await loadShipSettings();
  const next = {
    book: patch.book ?? before.book,
    label: patch.label ?? before.label,
    dailyCap: patch.dailyCap ?? before.dailyCap,
  };
  await db.orderAutomationRule.upsert({
    where: { key: BOOK_KEY },
    create: { key: BOOK_KEY, enabled: next.book, thresholdHours: next.dailyCap, updatedBy: ownerId },
    update: { enabled: next.book, thresholdHours: next.dailyCap, updatedBy: ownerId },
  });
  await db.orderAutomationRule.upsert({
    where: { key: LABEL_KEY },
    create: { key: LABEL_KEY, enabled: next.label, updatedBy: ownerId },
    update: { enabled: next.label, updatedBy: ownerId },
  });
  await db.auditLog.create({
    data: { actorId: ownerId, action: "SHIP_AUTO_SETTINGS_CHANGED", entity: "OrderAutomationRule", entityId: BOOK_KEY, after: { before, next } },
  });
  return loadShipSettings();
}

function startOfToday() {
  const day = new Date();
  day.setHours(0, 0, 0, 0);
  return day;
}

async function bookingsToday() {
  return db.auditLog.count({ where: { action: "SHIP_AUTO_BOOKED", createdAt: { gte: startOfToday() } } });
}

/** Tells the owner (in-app) and the seller (in-app) that an automatic booking did not go through. */
async function notifyBookingFailure(shipmentId: string, sellerId: string, message: string) {
  const seller = await db.seller.findUnique({ where: { id: sellerId }, select: { userId: true } });
  const dedupeBase = `ship-auto-fail-${shipmentId}-${Date.now()}`;
  const title = "Courier booking did not go through";
  const body = `${message} Open Shipping automation or the order to book this parcel manually.`;
  await db.notification.create({
    data: { audience: "OWNER", channel: "IN_APP", type: "SHIP_AUTO_BOOK_FAILED", title, body, dedupeKey: `${dedupeBase}-owner`, data: { shipmentId } },
  });
  if (seller?.userId) {
    await db.notification.create({
      data: { audience: "USER", userId: seller.userId, channel: "IN_APP", type: "SHIP_AUTO_BOOK_FAILED", title, body: "Your parcel for this order could not be booked for pickup yet. The store team has been alerted.", dedupeKey: `${dedupeBase}-seller`, data: { shipmentId } },
    });
  }
}

async function record(action: (typeof ACTIVITY_ACTIONS)[number], shipmentId: string, message: string) {
  await db.auditLog.create({ data: { actorId: null, action, entity: "Shipment", entityId: shipmentId, after: { message } } });
}

/** Seller parcels that the book switch would act on once their seller marks them ready. */
export async function waitingParcelCount() {
  return db.shipment.count({
    where: {
      status: "CREATED",
      cancelledAt: null,
      trackingNumber: null,
      bookingState: null,
      bookingAttempt: { lt: 3 },
      sellerId: { not: null },
      order: { isDemo: false },
    },
  });
}

export async function recentShipActivity(limit = 25) {
  const rows = await db.auditLog.findMany({
    where: { action: { in: [...ACTIVITY_ACTIONS] } },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: { action: true, entityId: true, after: true, createdAt: true },
  });
  return rows.map((row) => ({
    action: row.action,
    shipmentId: row.entityId,
    message: typeof row.after === "object" && row.after !== null && "message" in row.after ? String((row.after as { message: unknown }).message) : "",
    createdAt: row.createdAt.toISOString(),
  }));
}

export type ShipResultRow = { shipmentId: string; step: "book" | "label" | "cap"; ok: boolean; message: string };

export type AutoShipResult = { skipped: "disabled" | "not_configured" } | { skipped?: undefined; results: ShipResultRow[] };

/** Books, and optionally labels, one seller's open parcels for an order. Called from the seller's ready-to-ship action. */
export async function autoShipSellerParcels(orderId: string, sellerId: string): Promise<AutoShipResult> {
  const settings = await loadShipSettings();
  if (!settings.book) return { skipped: "disabled" };
  if (!isShiprocketConfigured()) return { skipped: "not_configured" };

  const parcels = await db.shipment.findMany({
    where: { orderId, sellerId, status: "CREATED", cancelledAt: null, trackingNumber: null, bookingState: null, bookingAttempt: { lt: 3 } },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });

  const results: ShipResultRow[] = [];
  for (const parcel of parcels) {
    if ((await bookingsToday()) >= settings.dailyCap) {
      const message = `Daily auto-booking cap of ${settings.dailyCap} reached. Book this parcel manually.`;
      results.push({ shipmentId: parcel.id, step: "cap", ok: false, message });
      break;
    }

    const booked = await bookShipment({ shipmentId: parcel.id, actorId: null });
    if (!booked.ok) {
      await record("SHIP_AUTO_BOOK_FAILED", parcel.id, booked.message);
      await notifyBookingFailure(parcel.id, sellerId, booked.message);
      results.push({ shipmentId: parcel.id, step: "book", ok: false, message: booked.message });
      continue;
    }
    await record("SHIP_AUTO_BOOKED", parcel.id, "Booked with Shiprocket.");
    results.push({ shipmentId: parcel.id, step: "book", ok: true, message: "Booked with Shiprocket." });

    if (!settings.label) continue;
    const label = await generateLabel(parcel.id, null);
    await record(label.ok ? "SHIP_AUTO_LABEL_CREATED" : "SHIP_AUTO_LABEL_FAILED", parcel.id, label.message);
    results.push({ shipmentId: parcel.id, step: "label", ok: label.ok, message: label.message });
  }
  return { results };
}
