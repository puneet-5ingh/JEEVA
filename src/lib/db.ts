import { PrismaClient } from "@prisma/client";
import { invalidateTags } from "@/lib/cache";

/**
 * Cache invalidation lives here, at the database client, so no write path can forget it: whenever a row that
 * storefront pages show is created, changed or deleted (product, variant stock, media, category, deal, offer,
 * seller status...), the cached copies of the affected product (and the product lists) are deleted.
 */

const WRITES = new Set(["create", "createMany", "createManyAndReturn", "update", "updateMany", "updateManyAndReturn", "upsert", "delete", "deleteMany"]);

// Changes here can change any list or product page (visibility, prices, menus), so they clear the whole catalogue.
const CATALOGUE_WIDE = new Set(["Category", "Brand", "FlashSale", "FlashSaleProduct", "Promotion", "PromotionProduct"]);

type Row = Record<string, unknown>;

/** Ids named in a where/data value: "id", { in: [...] } or { equals: "id" }. */
function idsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") {
    const v = value as { in?: unknown; equals?: unknown };
    if (Array.isArray(v.in)) return v.in.filter((x): x is string => typeof x === "string");
    if (typeof v.equals === "string") return [v.equals];
  }
  return [];
}

function rowsOf(result: unknown): Row[] {
  if (Array.isArray(result)) return result.filter((r): r is Row => Boolean(r) && typeof r === "object");
  return result && typeof result === "object" ? [result as Row] : [];
}

function field(args: Row, rows: Row[], name: string): string[] {
  const where = (args.where ?? {}) as Row;
  const data = (args.data ?? {}) as Row;
  const fromRows = rows.map((r) => r[name]).filter((x): x is string => typeof x === "string");
  return [...new Set([...idsOf(where[name]), ...idsOf(data[name]), ...fromRows])];
}

function tagsForWrite(model: string, operation: string, args: Row, result: unknown): string[] {
  const rows = rowsOf(result);
  if (CATALOGUE_WIDE.has(model)) return ["catalog", ...(model === "Category" ? ["navigation"] : [])];
  switch (model) {
    case "Product": {
      const ids = field(args, rows, "id");
      // A new product only appears in lists; a change to a product we cannot name clears every product.
      if (operation.startsWith("create")) return ["lists"];
      return ids.length ? ["lists", ...ids.map((id) => `product:${id}`)] : ["catalog"];
    }
    case "ProductVariant": {
      const variants = field(args, rows, "id");
      const products = field(args, rows, "productId");
      if (!variants.length && !products.length) return ["catalog"];
      return ["lists", ...variants.map((id) => `variant:${id}`), ...products.map((id) => `product:${id}`)];
    }
    case "ProductMedia": {
      const products = field(args, rows, "productId");
      return products.length ? ["lists", ...products.map((id) => `product:${id}`)] : ["catalog"];
    }
    case "VariantWarehouseStock":
    case "StockReservation": {
      const variants = field(args, rows, "variantId");
      return variants.length ? ["lists", ...variants.map((id) => `variant:${id}`)] : ["catalog"];
    }
    case "Seller": {
      // Only a status change hides or shows a seller's products.
      const data = (args.data ?? {}) as Row;
      return "status" in data || operation === "delete" || operation === "deleteMany" ? ["catalog"] : [];
    }
    default:
      return [];
  }
}

function createClient() {
  const base = new PrismaClient({ log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"] });
  return base.$extends({
    name: "jeeva-cache-invalidation",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const result = await query(args);
          if (WRITES.has(operation)) {
            try {
              invalidateTags(tagsForWrite(model, operation, (args ?? {}) as Row, result));
            } catch {
              // Never let cache housekeeping break a database write.
            }
          }
          return result;
        },
      },
    },
  });
}

// The extension only adds a hook after writes; queries, transactions and their types are unchanged, so the
// client keeps the plain PrismaClient type that the rest of the code (and Prisma.TransactionClient) expects.
const globalForPrisma = globalThis as unknown as { jeevaPrisma?: PrismaClient };

export const db: PrismaClient = globalForPrisma.jeevaPrisma ?? (createClient() as unknown as PrismaClient);

if (process.env.NODE_ENV !== "production") globalForPrisma.jeevaPrisma = db;
