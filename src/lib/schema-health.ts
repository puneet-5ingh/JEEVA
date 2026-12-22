import { db } from "@/lib/db";

/**
 * Detects a database that is behind the code (migrations not applied), the #1
 * cause of "Unable to sign in" after an update. Cached per process.
 */
let cached: { ok: boolean; missing: string[]; checkedAt: number } | null = null;

/** Columns introduced by recent migrations; if any is missing, migrations were not applied. */
const REQUIRED_COLUMNS: [table: string, column: string, migration: string][] = [
  ["Shipment", "bookingState", "20261212200000_shiprocket_fulfilment"],
  ["ReturnPickup", "id", "20261213090000_returns_pickup_cod_remittance"],
  ["ReturnInspection", "condition", "20261218180000_return_inspection"],
  ["Order", "codVerifiedAt", "20261218190000_cod_verification"],
  ["OrderItem", "supplierAccruedAt", "20261213120000_supplier_ledger_accrual"],
  ["Session", "secondFactorAt", "20261213140000_admin_two_factor"],
  ["User", "secondFactorFailures", "20261213140000_admin_two_factor"],
  ["PaymentGatewaySetting", "activeGateway", "20261216090000_payment_gateway_selector"],
  ["Payment", "providerStatus", "20261216090000_payment_gateway_selector"],
  ["Seller", "userId", "20261218090000_seller_onboarding"],
  ["SellerCategoryCommission", "commissionValue", "20261218090000_seller_onboarding"],
  ["OrderAutomationRule", "enabled", "20261218100000_order_automation_rules"],
  ["Warehouse", "code", "20261218110000_inventory_foundation"],
  ["VariantWarehouseStock", "onHand", "20261218110000_inventory_foundation"],
  ["InventoryLedgerEntry", "newOnHand", "20261218110000_inventory_foundation"],
  ["StockReservation", "status", "20261218110000_inventory_foundation"],
  ["ShipmentPick", "status", "20261218160000_warehouse_pick_pack"],
  ["ShipmentPickLine", "pickedQty", "20261218160000_warehouse_pick_pack"],
  ["Dispute", "respondBy", "20261222090000_disputes_and_reports"],
  ["DisputeMessage", "authorRole", "20261222090000_disputes_and_reports"],
  ["OrderItem", "sellerOfferDiscount", "20261222110000_seller_offer_funding"],
  ["OrderItem", "sellerShippingWaiver", "20261222110000_seller_offer_funding"],
  ["Product", "richContent", "20261222120000_rich_content_and_review_photos"],
  ["Review", "photos", "20261222120000_rich_content_and_review_photos"],
  ["ContentReport", "targetType", "20261222090000_disputes_and_reports"],
];

export async function checkSchemaReady(): Promise<{ ok: boolean; missing: string[] }> {
  if (cached && (cached.ok || Date.now() - cached.checkedAt < 15000)) return cached;
  try {
    const rows = await db.$queryRaw<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name FROM information_schema.columns
      WHERE table_schema = current_schema()`;
    const present = new Set(rows.map((row) => `${row.table_name}.${row.column_name}`));
    const missing = [...new Set(REQUIRED_COLUMNS.filter(([t, c]) => !present.has(`${t}.${c}`)).map(([, , m]) => m))];
    cached = { ok: missing.length === 0, missing, checkedAt: Date.now() };
  } catch {
    cached = { ok: false, missing: ["database unreachable (check DATABASE_URL and that PostgreSQL is running)"], checkedAt: Date.now() };
  }
  return cached;
}

export const SCHEMA_FIX_HINT =
  "Database is not up to date. Stop the server (Ctrl+C), then run: npx prisma migrate deploy  (safe: it only applies new migrations, never deletes data). Then start again with npm run dev.";
