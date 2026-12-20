import type { OrderStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { applyOrderStatusChange } from "@/lib/order-status-service";
import { bookShipment, generateLabel } from "@/lib/fulfilment/booking";
import { isShiprocketConfigured } from "@/lib/shiprocket";

/**
 * Order automations. Every rule is OFF until the owner turns it on, every run is
 * capped, and every change goes through the same services a manual action uses
 * (stock, coupon, history, audit and customer notifications stay consistent).
 */

export const AUTOMATION_KEYS = ["AUTO_CONFIRM_PREPAID", "AUTO_CONFIRM_COD", "AUTO_CANCEL_UNPAID_COD", "AUTO_BOOK_SHIPMENT", "AUTO_GENERATE_LABEL"] as const;
export type AutomationKey = (typeof AUTOMATION_KEYS)[number];

export type AutomationMeta = {
  key: AutomationKey;
  title: string;
  description: string;
  risk: string;
  hasThreshold: boolean;
  defaultThresholdHours: number | null;
  batchLimit: number;
};

export const AUTOMATION_META: Record<AutomationKey, AutomationMeta> = {
  AUTO_CONFIRM_PREPAID: {
    key: "AUTO_CONFIRM_PREPAID",
    title: "Confirm prepaid orders after payment",
    description: "Moves a new order to Confirmed once Razorpay has captured the payment, so it reaches the packing queue without manual work.",
    risk: "Only orders with a verified captured payment are touched. Nothing is cancelled.",
    hasThreshold: false,
    defaultThresholdHours: null,
    batchLimit: 50,
  },
  AUTO_CONFIRM_COD: {
    key: "AUTO_CONFIRM_COD",
    title: "Confirm COD orders automatically",
    description: "Confirms new Cash on Delivery orders after a short review window, once their stock is held, so they reach packing without manual work.",
    risk: "Only COD orders with stock held and no collected payment are confirmed. You can still cancel an order during the review window.",
    hasThreshold: true,
    defaultThresholdHours: 1,
    batchLimit: 25,
  },
  AUTO_CANCEL_UNPAID_COD: {
    key: "AUTO_CANCEL_UNPAID_COD",
    title: "Cancel unconfirmed COD orders",
    description: "Cancels Cash on Delivery orders that are still unconfirmed after the time limit, and returns their stock.",
    risk: "Changes real orders. Orders with any collected payment are never cancelled here; they need the refund flow.",
    hasThreshold: true,
    defaultThresholdHours: 48,
    batchLimit: 25,
  },
  AUTO_BOOK_SHIPMENT: {
    key: "AUTO_BOOK_SHIPMENT",
    title: "Book courier for confirmed orders",
    description: "Books a Shiprocket pickup for parcels of confirmed orders that have no courier booking yet.",
    risk: "Creates real courier bookings and may cost money. Runs only when Shiprocket is configured.",
    hasThreshold: false,
    defaultThresholdHours: null,
    batchLimit: 10,
  },
  AUTO_GENERATE_LABEL: {
    key: "AUTO_GENERATE_LABEL",
    title: "Generate shipping labels for booked parcels",
    description: "Creates the Shiprocket shipping label for parcels that already have an AWB, so sellers can download it from their Orders page.",
    risk: "Calls Shiprocket to create labels only. No new courier bookings, no money movement. Runs only when Shiprocket is configured.",
    hasThreshold: false,
    defaultThresholdHours: null,
    batchLimit: 20,
  },
};

export type RuleState = {
  key: AutomationKey;
  enabled: boolean;
  thresholdHours: number | null;
  lastRunAt: string | null;
  lastRunSummary: string | null;
  updatedBy: string | null;
};

export async function loadRules(): Promise<RuleState[]> {
  const existing = await db.orderAutomationRule.findMany();
  const byKey = new Map(existing.map((row) => [row.key, row]));
  return AUTOMATION_KEYS.map((key) => {
    const row = byKey.get(key);
    return {
      key,
      enabled: row?.enabled ?? false,
      thresholdHours: row ? row.thresholdHours : AUTOMATION_META[key].defaultThresholdHours,
      lastRunAt: row?.lastRunAt ? row.lastRunAt.toISOString() : null,
      lastRunSummary: row?.lastRunSummary ?? null,
      updatedBy: row?.updatedBy ?? null,
    };
  });
}

function cutoffFor(hours: number) {
  return new Date(Date.now() - hours * 60 * 60 * 1000);
}

/** Orders or parcels that match a rule right now. Read-only: used for previews and runs. */
async function findCandidates(rule: RuleState, limit: number): Promise<{ orderId: string; shipmentId?: string }[]> {
  if (rule.key === "AUTO_CONFIRM_PREPAID") {
    const orders = await db.order.findMany({
      where: {
        isDemo: false,
        status: { in: ["ORDER_PLACED", "PENDING_CONFIRMATION"] },
        payments: { some: { provider: "RAZORPAY", status: "CAPTURED" } },
      },
      select: { id: true },
      orderBy: { placedAt: "asc" },
      take: limit,
    });
    return orders.map((o) => ({ orderId: o.id }));
  }

  if (rule.key === "AUTO_CANCEL_UNPAID_COD") {
    const hours = rule.thresholdHours ?? AUTOMATION_META.AUTO_CANCEL_UNPAID_COD.defaultThresholdHours ?? 48;
    const orders = await db.order.findMany({
      where: {
        isDemo: false,
        status: { in: ["ORDER_PLACED", "PENDING_CONFIRMATION"] },
        placedAt: { lt: cutoffFor(hours) },
        payments: {
          some: { provider: "COD" },
          none: { status: { in: ["CAPTURED", "COD_COLLECTED", "PARTIALLY_REFUNDED", "REFUNDED"] } },
        },
      },
      select: { id: true },
      orderBy: { placedAt: "asc" },
      take: limit,
    });
    return orders.map((o) => ({ orderId: o.id }));
  }

  if (rule.key === "AUTO_CONFIRM_COD") {
    const hours = rule.thresholdHours ?? AUTOMATION_META.AUTO_CONFIRM_COD.defaultThresholdHours ?? 1;
    const orders = await db.order.findMany({
      where: {
        isDemo: false,
        status: { in: ["ORDER_PLACED", "PENDING_CONFIRMATION"] },
        placedAt: { lt: cutoffFor(hours) },
        payments: {
          some: { provider: "COD" },
          none: { status: { in: ["CAPTURED", "COD_COLLECTED", "PARTIALLY_REFUNDED", "REFUNDED"] } },
        },
        // Verification-required COD orders wait until the customer enters their emailed code.
        OR: [{ codVerificationRequired: false }, { codVerifiedAt: { not: null } }],
        // Only orders whose stock is actually held. Legacy orders without holds are left alone.
        stockReservations: { some: { status: "ACTIVE" } },
      },
      select: { id: true },
      orderBy: { placedAt: "asc" },
      take: limit,
    });
    return orders.map((o) => ({ orderId: o.id }));
  }

  if (rule.key === "AUTO_GENERATE_LABEL") {
    const labelled = await db.shipment.findMany({
      where: {
        externalShipmentId: { not: null },
        trackingNumber: { not: null },
        labelUrl: null,
        cancelledAt: null,
        order: { isDemo: false },
      },
      select: { id: true, orderId: true },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
    return labelled.map((s) => ({ orderId: s.orderId, shipmentId: s.id }));
  }

  // AUTO_BOOK_SHIPMENT
  const shipments = await db.shipment.findMany({
    where: {
      status: "CREATED",
      bookingState: null,
      trackingNumber: null,
      bookingAttempt: { lt: 3 },
      order: { isDemo: false, status: { in: ["CONFIRMED", "PROCESSING", "PACKING"] } },
    },
    select: { id: true, orderId: true },
    orderBy: { createdAt: "asc" },
    take: limit,
  });
  return shipments.map((s) => ({ orderId: s.orderId, shipmentId: s.id }));
}

export async function previewRule(rule: RuleState): Promise<{ count: number; capped: boolean }> {
  const limit = AUTOMATION_META[rule.key].batchLimit;
  const found = await findCandidates(rule, limit + 1);
  return { count: Math.min(found.length, limit), capped: found.length > limit };
}

export type RunSummary = {
  key: AutomationKey;
  matched: number;
  done: number;
  failed: number;
  skipped: string | null;
  errors: string[];
};

async function runOne(rule: RuleState, actorId: string | null, ownerIdForCancel: string | null): Promise<RunSummary> {
  const meta = AUTOMATION_META[rule.key];
  const summary: RunSummary = { key: rule.key, matched: 0, done: 0, failed: 0, skipped: null, errors: [] };

  if ((rule.key === "AUTO_BOOK_SHIPMENT" || rule.key === "AUTO_GENERATE_LABEL") && !isShiprocketConfigured()) {
    summary.skipped = "Shiprocket is not configured.";
    return summary;
  }
  if (rule.key === "AUTO_CANCEL_UNPAID_COD" && !ownerIdForCancel) {
    summary.skipped = "No owner on record to attribute cancellations to. Enable the rule again from the Automation page.";
    return summary;
  }

  const candidates = await findCandidates(rule, meta.batchLimit);
  summary.matched = candidates.length;

  for (const candidate of candidates) {
    try {
      if (rule.key === "AUTO_GENERATE_LABEL" && candidate.shipmentId) {
        const result = await generateLabel(candidate.shipmentId, actorId);
        if (result.ok) summary.done += 1;
        else { summary.failed += 1; if (summary.errors.length < 5) summary.errors.push(result.message); }
        continue;
      }

      if (rule.key === "AUTO_BOOK_SHIPMENT" && candidate.shipmentId) {
        const result = await bookShipment({ shipmentId: candidate.shipmentId, actorId });
        if (result.ok) summary.done += 1;
        else { summary.failed += 1; if (summary.errors.length < 5) summary.errors.push(result.message); }
        continue;
      }

      if (rule.key === "AUTO_CONFIRM_PREPAID") {
        await applyOrderStatusChange({
          orderId: candidate.orderId,
          nextStatus: "CONFIRMED" as OrderStatus,
          note: "Auto-confirmed: prepaid payment captured.",
          actor: { id: actorId ?? "system", isOwner: false },
          ip: null,
          source: "automation",
        });
        summary.done += 1;
        continue;
      }

      if (rule.key === "AUTO_CONFIRM_COD") {
        await applyOrderStatusChange({
          orderId: candidate.orderId,
          nextStatus: "CONFIRMED" as OrderStatus,
          note: "Auto-confirmed: COD order passed the review window with stock held.",
          actor: { id: actorId ?? "system", isOwner: false },
          ip: null,
          source: "automation",
        });
        summary.done += 1;
        continue;
      }

      // AUTO_CANCEL_UNPAID_COD: cancellation is owner-only, attributed to the owner who enabled the rule.
      await applyOrderStatusChange({
        orderId: candidate.orderId,
        nextStatus: "CANCELLED" as OrderStatus,
        note: `Auto-cancelled: COD order not confirmed within ${rule.thresholdHours ?? meta.defaultThresholdHours} hours.`,
        actor: { id: ownerIdForCancel ?? "system", isOwner: true },
        ip: null,
        source: "automation",
      });
      summary.done += 1;
    } catch (error) {
      summary.failed += 1;
      const message = error instanceof Error ? error.message : "Unknown error";
      if (summary.errors.length < 5) summary.errors.push(message.slice(0, 160));
    }
  }
  return summary;
}

/**
 * Runs every enabled rule once. `actorId` is the owner who triggered a manual run;
 * for scheduled runs we attribute owner-only actions to the owner who last changed the rule.
 */
export async function runOrderAutomations(trigger: "cron" | "owner", actorId: string | null) {
  const rules = await loadRules();
  const results: RunSummary[] = [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const ownerForCancel = actorId ?? rule.updatedBy;
    const summary = await runOne(rule, actorId ?? rule.updatedBy, ownerForCancel);
    results.push(summary);

    const text = summary.skipped
      ? `Skipped: ${summary.skipped}`
      : `Matched ${summary.matched} · done ${summary.done} · failed ${summary.failed}`;
    await db.orderAutomationRule.update({
      where: { key: rule.key },
      data: { lastRunAt: new Date(), lastRunSummary: text },
    });
    await db.auditLog.create({
      data: {
        actorId: actorId ?? rule.updatedBy,
        action: "ORDER_AUTOMATION_RUN",
        entity: "OrderAutomationRule",
        entityId: rule.key,
        after: { trigger, ...summary } as unknown as Prisma.InputJsonValue,
      },
    });
  }
  return results;
}
