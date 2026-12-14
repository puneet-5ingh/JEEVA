export type AggregatedOrderStatus =
  | "SHIPPED"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "RETURNED"
  | null;

const RETURNED_PARCEL = new Set(["RETURNED_TO_SENDER", "RTO_DELIVERED"]);
const PRE_SHIPMENT_ORDER = new Set(["CONFIRMED", "PROCESSING", "PACKING"]);
const PRE_PICKUP_PARCEL = new Set(["CREATED", "CANCELLED", "FAILED"]);

/**
 * Derive customer-order fulfilment state from every internal parcel.
 * Never advance an order outside active fulfilment; mixed delivery/RTO
 * outcomes remain visible for owner review instead of being misclassified.
 * Cancelled (voided) parcels are ignored.
 */
export function aggregateOrderStatus(
  currentOrderStatus: string,
  shipmentStatuses: readonly string[],
): AggregatedOrderStatus {
  const statuses = shipmentStatuses.filter((status) => status !== "CANCELLED");

  if (
    statuses.length === 0 ||
    (currentOrderStatus !== "SHIPPED" &&
      currentOrderStatus !== "OUT_FOR_DELIVERY")
  ) {
    return null;
  }

  if (statuses.every((status) => status === "DELIVERED")) {
    return "DELIVERED";
  }

  if (statuses.every((status) => RETURNED_PARCEL.has(status))) {
    return "RETURNED";
  }

  if (
    currentOrderStatus === "SHIPPED" &&
    statuses.every(
      (status) => status === "OUT_FOR_DELIVERY" || status === "DELIVERED",
    )
  ) {
    return "OUT_FOR_DELIVERY";
  }

  return null;
}

/**
 * Full order derivation used by courier automation: a pre-shipment order
 * becomes SHIPPED once any parcel has been picked up, then the regular
 * aggregation applies. Returns the final target status, or null for no change.
 */
export function deriveOrderStatus(
  currentOrderStatus: string,
  shipmentStatuses: readonly string[],
): AggregatedOrderStatus {
  let status = currentOrderStatus;
  let changed: AggregatedOrderStatus = null;

  if (
    PRE_SHIPMENT_ORDER.has(status) &&
    shipmentStatuses.some((parcel) => !PRE_PICKUP_PARCEL.has(parcel))
  ) {
    status = "SHIPPED";
    changed = "SHIPPED";
  }

  const aggregated = aggregateOrderStatus(status, shipmentStatuses);
  return aggregated && aggregated !== status ? aggregated : changed;
}
