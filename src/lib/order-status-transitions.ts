/**
 * Allowed order-level status moves. Shared by the server (which enforces them) and
 * the admin UI (which only offers them), so the two can never disagree.
 * Parcel dispatch and delivery are driven by shipment updates, not by this map.
 *
 * ON_HOLD and EXCEPTION block booking and dispatch (both routes accept only
 * specific statuses), so a held order cannot ship until it is moved back.
 */
export const transitions: Record<string, string[]> = {
  ORDER_PLACED: ["PENDING_CONFIRMATION", "PAYMENT_PENDING", "CONFIRMED", "CANCELLED"],
  PAYMENT_PENDING: ["CONFIRMED", "CANCELLED"],
  PENDING_CONFIRMATION: ["CONFIRMED", "ON_HOLD", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "ON_HOLD", "EXCEPTION", "CANCELLED"],
  ON_HOLD: ["PROCESSING", "CONFIRMED", "EXCEPTION", "CANCELLED"],
  PROCESSING: ["PACKING", "ON_HOLD", "EXCEPTION", "CANCELLED"],
  PACKING: ["EXCEPTION", "CANCELLED"],
  EXCEPTION: ["PROCESSING", "ON_HOLD", "CANCELLED"],
  // Set by fulfilment (partial or full packing), never by this shortcut.
  PARTIALLY_FULFILLED: [],
  FULFILLED: [],
  SHIPPED: [],
  OUT_FOR_DELIVERY: [],
  DELIVERED: [],
  // Returns/refunds have dedicated inspection and payment reconciliation flows.
  RETURN_REQUESTED: [],
  RETURNED: [],
  CANCELLED: [],
  REFUNDED: [],
};
