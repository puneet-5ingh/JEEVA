/**
 * Commission resolution at order time. Priority:
 *   1. product's own commission (if set)
 *   2. supplier's commission (if set)
 *   3. category default (if the rule is active)
 *   4. 0% (no commission)
 * The result is stored on the order item as a snapshot, so later rule changes never alter past orders.
 */
type CommissionSource = {
  commissionType: string;
  commissionValue: unknown;
};

export type CommissionInput = CommissionSource & {
  seller?: CommissionSource | null;
  category?: { sellerCommission?: (CommissionSource & { isActive: boolean }) | null } | null;
};

export function commissionFieldsFor(product: CommissionInput): {
  commissionType: "PERCENTAGE" | "FIXED";
  commissionValue: string;
} {
  if (product.commissionValue != null) {
    return { commissionType: product.commissionType === "FIXED" ? "FIXED" : "PERCENTAGE", commissionValue: String(product.commissionValue) };
  }
  if (product.seller && product.seller.commissionValue != null) {
    return { commissionType: product.seller.commissionType === "FIXED" ? "FIXED" : "PERCENTAGE", commissionValue: String(product.seller.commissionValue) };
  }
  const rule = product.category?.sellerCommission;
  if (rule && rule.isActive && rule.commissionValue != null) {
    return { commissionType: rule.commissionType === "FIXED" ? "FIXED" : "PERCENTAGE", commissionValue: String(rule.commissionValue) };
  }
  return { commissionType: "PERCENTAGE", commissionValue: "0" };
}
