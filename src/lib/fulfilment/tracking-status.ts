/**
 * Pure courier-status logic for JEEVA parcels. No database or network access,
 * so every rule here is unit-tested (tests/tracking-status.test.ts).
 */

export type ParcelStatus =
  | "CREATED"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "NDR"
  | "DELIVERED"
  | "FAILED"
  | "LOST"
  | "DAMAGED"
  | "RETURNED_TO_SENDER"
  | "RTO_INITIATED"
  | "RTO_IN_TRANSIT"
  | "RTO_DELIVERED"
  | "CANCELLED";

export type MappedCourierStatus =
  | { kind: "status"; status: ParcelStatus }
  /** Pre-pickup provider steps (AWB assigned, pickup scheduled...): record only. */
  | { kind: "informational" }
  /** Unrecognised provider status: record and alert the owner, never guess. */
  | { kind: "unknown" };

const TERMINAL: ReadonlySet<ParcelStatus> = new Set([
  "DELIVERED",
  "RTO_DELIVERED",
  "RETURNED_TO_SENDER",
  "CANCELLED",
  "FAILED",
  "LOST",
  "DAMAGED",
]);

const RTO_BRANCH: ReadonlySet<ParcelStatus> = new Set([
  "RTO_INITIATED",
  "RTO_IN_TRANSIT",
  "RTO_DELIVERED",
  "RETURNED_TO_SENDER",
]);

/** Forward-path rank. NDR sits beside OUT_FOR_DELIVERY (re-attempts move between them). */
const FORWARD_RANK: Partial<Record<ParcelStatus, number>> = {
  CREATED: 0,
  PICKED_UP: 1,
  IN_TRANSIT: 2,
  OUT_FOR_DELIVERY: 3,
  NDR: 3,
  DELIVERED: 4,
};

const RTO_RANK: Partial<Record<ParcelStatus, number>> = {
  RTO_INITIATED: 1,
  RTO_IN_TRANSIT: 2,
  RTO_DELIVERED: 3,
  // Legacy manual status, equivalent to RTO_DELIVERED.
  RETURNED_TO_SENDER: 3,
};

export function isTerminalParcelStatus(status: string): boolean {
  return TERMINAL.has(status as ParcelStatus);
}

/** Statuses meaning the courier physically has (or had) the parcel. */
export function isPostPickup(status: string): boolean {
  return status !== "CREATED" && status !== "CANCELLED";
}

function normalise(text: string): string {
  return text.toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Map a Shiprocket status label to a JEEVA parcel status. Matching is done
 * on the label (most specific phrases first) because numeric status IDs vary
 * by courier and API version. Anything unrecognised returns "unknown".
 */
export function mapCourierStatus(label: string | null | undefined): MappedCourierStatus {
  if (!label) return { kind: "unknown" };
  const s = normalise(label);

  // Return-to-origin family: check before the generic "delivered" / "in transit".
  if (/^rto\b|return to origin|returned to origin/.test(s)) {
    if (/delivered/.test(s)) return { kind: "status", status: "RTO_DELIVERED" };
    if (/in transit|out for delivery|ofd|reached/.test(s)) return { kind: "status", status: "RTO_IN_TRANSIT" };
    return { kind: "status", status: "RTO_INITIATED" };
  }

  if (/undelivered|\bndr\b|delivery failed|failed delivery|not delivered|delivery attempt/.test(s)) {
    return { kind: "status", status: "NDR" };
  }
  if (/^delivered\b|^shipment delivered/.test(s)) return { kind: "status", status: "DELIVERED" };
  if (/out for delivery/.test(s)) return { kind: "status", status: "OUT_FOR_DELIVERY" };
  // A cancellation *request* is not a cancellation: the courier may still pick up.
  if (/cancell?ation request|cancel request/.test(s)) return { kind: "informational" };
  if (/^(shipment |order )?cancell?ed\b/.test(s)) return { kind: "status", status: "CANCELLED" };
  if (/\blost\b/.test(s)) return { kind: "status", status: "LOST" };
  if (/damaged|destroyed|disposed/.test(s)) return { kind: "status", status: "DAMAGED" };

  // Pre-pickup provider steps. Check before "picked up" because "out for pickup" is pre-pickup.
  if (/out for pickup|pickup scheduled|pickup generated|pickup queued|pickup rescheduled|pickup exception|pickup error|awb assigned|label generated|manifest generated|^new$|^ready to ship|invoiced/.test(s)) {
    return { kind: "informational" };
  }
  if (/picked up|pickup completed|pickup done/.test(s)) return { kind: "status", status: "PICKED_UP" };
  if (/in transit|shipped|reached|destination hub|origin hub|misrouted|delayed|connected|received at/.test(s)) {
    return { kind: "status", status: "IN_TRANSIT" };
  }
  return { kind: "unknown" };
}

/**
 * Decide the parcel's next status. Returns null when the incoming status must
 * be ignored (regression, duplicate, terminal parcel, or impossible jump).
 */
export function nextParcelStatus(current: string, incoming: ParcelStatus): ParcelStatus | null {
  const cur = current as ParcelStatus;
  if (cur === incoming) return null;
  if (TERMINAL.has(cur)) return null;

  if (incoming === "CANCELLED") return cur === "CREATED" ? "CANCELLED" : null;
  // Loss/damage only applies once the courier actually has the parcel.
  if (incoming === "LOST" || incoming === "DAMAGED") return isPostPickup(cur) ? incoming : null;

  // Once a parcel is returning to origin it can never re-enter the forward path.
  if (RTO_BRANCH.has(cur)) {
    const a = RTO_RANK[cur] ?? 0;
    const b = RTO_RANK[incoming];
    return b !== undefined && b > a ? incoming : null;
  }

  if (RTO_RANK[incoming] !== undefined) {
    // RTO can start from any post-pickup forward state.
    return isPostPickup(cur) ? incoming : null;
  }

  const a = FORWARD_RANK[cur];
  const b = FORWARD_RANK[incoming];
  if (a === undefined || b === undefined) return null;

  // Re-attempt cycle: NDR <-> OUT_FOR_DELIVERY, and NDR -> IN_TRANSIT (rerouted).
  if (cur === "NDR" && (incoming === "OUT_FOR_DELIVERY" || incoming === "IN_TRANSIT")) return incoming;
  if (incoming === "NDR") return cur === "CREATED" ? null : "NDR";

  return b > a ? incoming : null;
}

/**
 * Stable dedupe key for one courier event, shared by the webhook and the
 * scheduled sync so the same scan is never applied twice.
 */
export function trackingEventKey(label: string, at: Date): string {
  return `ev:${normalise(label)}@${at.toISOString()}`.slice(0, 190);
}

/** Customer-facing parcel labels (never mention supplier or pickup origin). */
export const PARCEL_STATUS_LABELS: Record<string, string> = {
  CREATED: "Preparing",
  PICKED_UP: "Picked up",
  IN_TRANSIT: "In transit",
  OUT_FOR_DELIVERY: "Out for delivery",
  NDR: "Delivery attempt unsuccessful",
  DELIVERED: "Delivered",
  FAILED: "Delivery issue",
  LOST: "Lost in transit",
  DAMAGED: "Damaged in transit",
  RETURNED_TO_SENDER: "Returned",
  RTO_INITIATED: "Being returned",
  RTO_IN_TRANSIT: "Being returned",
  RTO_DELIVERED: "Returned",
  CANCELLED: "Cancelled",
};
