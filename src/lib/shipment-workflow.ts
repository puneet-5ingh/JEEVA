export type AggregatedOrderStatus =
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "RETURNED"
  | null;

/**
 * Derive customer-order fulfilment state from every internal parcel.
 * Never advance an order outside active fulfilment; mixed delivery/RTO
 * outcomes remain visible for owner review instead of being misclassified.
 */
export function aggregateOrderStatus(
  currentOrderStatus: string,
  shipmentStatuses: readonly string[],
): AggregatedOrderStatus {
  if (
    shipmentStatuses.length === 0 ||
    (currentOrderStatus !== "SHIPPED" &&
      currentOrderStatus !== "OUT_FOR_DELIVERY")
  ) {
    return null;
  }

  if (shipmentStatuses.every((status) => status === "DELIVERED")) {
    return "DELIVERED";
  }

  if (shipmentStatuses.every((status) => status === "RETURNED_TO_SENDER")) {
    return "RETURNED";
  }

  if (
    currentOrderStatus === "SHIPPED" &&
    shipmentStatuses.every(
      (status) => status === "OUT_FOR_DELIVERY" || status === "DELIVERED",
    )
  ) {
    return "OUT_FOR_DELIVERY";
  }

  return null;
}
