// Pure stock rules. No database access, so they are unit-tested directly.
// Available = onHand - reserved - damaged. Incoming stock is never sellable.

export type StockLevels = {
  onHand: number;
  reserved: number;
  damaged: number;
  incoming: number;
  reorderLevel: number;
  safetyStock: number;
};

export type StockStatus =
  | "IN_STOCK"
  | "LOW"
  | "CRITICAL"
  | "OUT_OF_STOCK"
  | "INCOMING"
  | "DAMAGED"
  | "DISCONTINUED";

const QUANTITY_FIELDS = ["onHand", "reserved", "damaged", "incoming", "reorderLevel", "safetyStock"] as const;

function assertQuantities(levels: StockLevels) {
  for (const field of QUANTITY_FIELDS) {
    const value = levels[field];
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`INVALID_STOCK_QUANTITY:${field}`);
    }
  }
}

export function availableQuantity(levels: StockLevels): number {
  assertQuantities(levels);
  return levels.onHand - levels.reserved - levels.damaged;
}

export function stockStatus(levels: StockLevels, options: { discontinued?: boolean } = {}): StockStatus {
  assertQuantities(levels);
  if (options.discontinued) return "DISCONTINUED";

  const available = availableQuantity(levels);
  if (available <= 0) {
    if (levels.incoming > 0) return "INCOMING";
    if (levels.damaged > 0) return "DAMAGED";
    return "OUT_OF_STOCK";
  }
  if (available <= levels.safetyStock) return "CRITICAL";
  if (available <= levels.reorderLevel) return "LOW";
  return "IN_STOCK";
}
