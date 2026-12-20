// Reconciliation report. Run after test orders, before any deploy:
//   npm run inventory:check
// Exit code 1 means at least one invariant is broken.
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const [variants, rows, ledgerSums, holdSums] = await Promise.all([
    db.productVariant.findMany({ select: { id: true, sku: true, stock: true } }),
    db.variantWarehouseStock.findMany({ select: { variantId: true, warehouseId: true, onHand: true, reserved: true, damaged: true } }),
    db.inventoryLedgerEntry.groupBy({ by: ["variantId", "warehouseId"], _sum: { delta: true } }),
    db.stockReservation.groupBy({ by: ["variantId", "warehouseId"], where: { status: "ACTIVE" }, _sum: { quantity: true } }),
  ]);

  const ledger = new Map(ledgerSums.map((r) => [`${r.variantId}|${r.warehouseId}`, r._sum.delta ?? 0]));
  const holds = new Map(holdSums.map((r) => [`${r.variantId}|${r.warehouseId}`, r._sum.quantity ?? 0]));
  const availableByVariant = new Map<string, number>();
  const problems: string[] = [];

  for (const row of rows) {
    const key = `${row.variantId}|${row.warehouseId}`;
    if (row.onHand < 0 || row.reserved < 0 || row.damaged < 0 || row.reserved + row.damaged > row.onHand) {
      problems.push(`NEGATIVE OR OVER-RESERVED: variant ${row.variantId}, warehouse ${row.warehouseId}: onHand ${row.onHand}, reserved ${row.reserved}, damaged ${row.damaged}`);
    }
    if ((ledger.get(key) ?? 0) !== row.onHand) {
      problems.push(`LEDGER MISMATCH: variant ${row.variantId}, warehouse ${row.warehouseId}: ledger ${ledger.get(key) ?? 0}, onHand ${row.onHand}`);
    }
    if ((holds.get(key) ?? 0) !== row.reserved) {
      problems.push(`HOLD MISMATCH: variant ${row.variantId}, warehouse ${row.warehouseId}: active holds ${holds.get(key) ?? 0}, reserved ${row.reserved}`);
    }
    availableByVariant.set(row.variantId, (availableByVariant.get(row.variantId) ?? 0) + (row.onHand - row.reserved - row.damaged));
  }

  for (const variant of variants) {
    const warehouseAvailable = availableByVariant.get(variant.id) ?? 0;
    if (variant.stock !== warehouseAvailable) {
      problems.push(`STOREFRONT MISMATCH: ${variant.sku}: ProductVariant.stock ${variant.stock}, warehouse available ${warehouseAvailable}`);
    }
  }

  console.log(`Variants checked: ${variants.length}`);
  console.log(`Warehouse rows checked: ${rows.length}`);
  if (problems.length === 0) {
    console.log("OK: ledger, holds, warehouse rows and storefront stock all agree.");
    return 0;
  }
  console.log(`PROBLEMS FOUND: ${problems.length}`);
  for (const problem of problems.slice(0, 200)) console.log(" - " + problem);
  return 1;
}

main()
  .then((code) => { process.exitCode = code; })
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => db.$disconnect());
