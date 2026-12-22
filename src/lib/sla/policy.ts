export type SlaSubject = "ORDER" | "RETURN" | "SELLER";

export type SlaRule = {
  id: string;
  subject: SlaSubject;
  statuses: readonly string[];
  /** Hours an item may stay in one of `statuses` before it counts as a breach. */
  limitHours: number;
  label: string;
};

/** Every limit is at least 24 hours, so the cron can safely skip anything newer. */
export const SLA_RULES: readonly SlaRule[] = [
  { id: "ORDER_CONFIRM", subject: "ORDER", statuses: ["ORDER_PLACED", "PENDING_CONFIRMATION"], limitHours: 24, label: "Order not confirmed" },
  { id: "ORDER_PACK", subject: "ORDER", statuses: ["CONFIRMED", "PROCESSING"], limitHours: 48, label: "Order not packed" },
  { id: "ORDER_EXCEPTION", subject: "ORDER", statuses: ["EXCEPTION", "ON_HOLD"], limitHours: 24, label: "Order exception unresolved" },
  { id: "RETURN_DECISION", subject: "RETURN", statuses: ["REQUESTED"], limitHours: 48, label: "Return awaiting decision" },
  { id: "RETURN_INSPECTION", subject: "RETURN", statuses: ["RECEIVED"], limitHours: 72, label: "Received return not inspected" },
  // Marketplace sellers: accept a new order within 24 hours, then pack and hand it to the courier within 48.
  { id: "SELLER_ACCEPT", subject: "SELLER", statuses: ["NEW"], limitHours: 24, label: "Seller has not accepted the order" },
  { id: "SELLER_DISPATCH", subject: "SELLER", statuses: ["ACCEPTED", "PACKED"], limitHours: 48, label: "Seller has not made the order ready to ship" },
];

export const SLA_MIN_LIMIT_HOURS = 24;

/**
 * Returns how far past the limit an item is, or null when it is within limits.
 * Exactly at the limit is not a breach; the limit is strictly exceeded.
 */
export function evaluateSla(rule: SlaRule, input: { status: string; enteredAt: Date; now: Date }): { hoursOver: number } | null {
  if (!rule.statuses.includes(input.status)) return null;
  const hours = (input.now.getTime() - input.enteredAt.getTime()) / 3_600_000;
  if (hours <= rule.limitHours) return null;
  return { hoursOver: Math.round((hours - rule.limitHours) * 10) / 10 };
}

export function rulesFor(subject: SlaSubject, status: string): SlaRule[] {
  return SLA_RULES.filter((rule) => rule.subject === subject && rule.statuses.includes(status));
}

/** One alert per breach: a new time in the same status alerts again, a re-check does not. */
export function slaDedupeKey(rule: SlaRule, entityId: string, enteredAt: Date): string {
  return `sla-${rule.id}-${entityId}-${enteredAt.getTime()}`;
}
