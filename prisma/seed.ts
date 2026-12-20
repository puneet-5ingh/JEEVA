/**
 * DEVELOPMENT SEED. Demo rows are flagged isDemo = true (where the model has the flag) and demo
 * product titles end in "(demo)". Refuses to run in production.
 */
import { PrismaClient, Prisma, Gender } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed demo data in production.");
  const pw = process.env.SEED_PASSWORD;
if (!pw || pw.length < 16) {
  throw new Error("SEED_PASSWORD must be set to at least 16 characters before running the seed.");
}
  const passwordHash = await bcrypt.hash(pw, 12);

  // ── Roles & users ──
  const opsRole = await db.adminRole.upsert({
    where: { name: "Order Manager" }, update: {},
    create: { name: "Order Manager", permissions: ["orders:read", "orders:update", "inventory:update", "products:read"] },
  });
  const mkUser = (email: string, name: string, role: "CUSTOMER" | "ADMIN" | "SUPER_ADMIN", extra: Partial<Prisma.UserUncheckedCreateInput> = {}) =>
    db.user.upsert({
      where: { email }, update: {},
      create: { email, name, role, passwordHash, emailVerified: new Date(), isDemo: true, ...extra },
    });
  await mkUser("owner@jeeva.local", "Demo Owner", "SUPER_ADMIN");
  await mkUser("manager@jeeva.local", "Demo Order Manager", "ADMIN", { adminRoleId: opsRole.id });
  await mkUser("customer@jeeva.local", "Demo Customer", "CUSTOMER", { consentPersonalization: true });

  // ── Categories: Men / Women with subcategories ──
  const top = async (name: string, slug: string, sortOrder: number) =>
    db.category.upsert({ where: { slug }, update: {}, create: { name, slug, sortOrder } });
  const men = await top("Men", "men", 1);
  const women = await top("Women", "women", 2);
  const subs: Record<string, string> = {};
  const addSub = async (parent: { id: string }, name: string, slug: string, order: number) => {
    const c = await db.category.upsert({ where: { slug }, update: {}, create: { name, slug, parentId: parent.id, sortOrder: order } });
    subs[slug] = c.id;
  };
  await addSub(men, "Shirts", "men-shirts", 1);
  await addSub(men, "T-Shirts", "men-t-shirts", 2);
  await addSub(men, "Jackets", "men-jackets", 3);
  await addSub(women, "Dresses", "women-dresses", 1);
  await addSub(women, "Tops", "women-tops", 2);
  await addSub(women, "Co-ords", "women-co-ords", 3);

  for (const c of [men, women]) {
    await db.sizeGuide.upsert({
      where: { categoryId: c.id }, update: {},
      create: { categoryId: c.id, title: `${c.name} size guide`, unit: "cm",
        table: { columns: ["Size", "Chest", "Waist", "Length"], rows: [["S", "92", "78", "68"], ["M", "98", "84", "70"], ["L", "104", "90", "72"], ["XL", "110", "96", "74"]] } },
    });
  }
  const brandJeeva = await db.brand.upsert({ where: { slug: "jeeva" }, update: {}, create: { name: "JEEVA", slug: "jeeva", isFeatured: true } });

  // ── Products ──
  const colors = [{ name: "Black", hex: "#111111" }, { name: "Ivory", hex: "#F1ECE2" }];
  const sizes = ["S", "M", "L", "XL"];
  type Item = { t: string; s: string; cat: string; g: Gender; price: number; was: number | null; badge?: string; flags?: Record<string, unknown> };
  const items: Item[] = [
    { t: "Oxford Linen Shirt (demo)", s: "oxford-linen-shirt-demo", cat: "men-shirts", g: "MEN", price: 3499, was: 3999, flags: { isNewArrival: true, isBestSeller: true, salesCount: 80 } },
    { t: "Heavyweight Cotton Tee (demo)", s: "heavyweight-cotton-tee-demo", cat: "men-t-shirts", g: "MEN", price: 1999, was: 2499, badge: "Best seller", flags: { isBestSeller: true, isFeatured: true, salesCount: 120 } },
    { t: "Tailored Bomber Jacket (demo)", s: "tailored-bomber-jacket-demo", cat: "men-jackets", g: "MEN", price: 8999, was: null, badge: "Limited", flags: { isNewArrival: true, isFeatured: true } },
    { t: "Silk-blend Wrap Dress (demo)", s: "silk-wrap-dress-demo", cat: "women-dresses", g: "WOMEN", price: 6499, was: 7999, badge: "Trending", flags: { isTrending: true, isFeatured: true, salesCount: 60 } },
    { t: "Structured Linen Top (demo)", s: "structured-linen-top-demo", cat: "women-tops", g: "WOMEN", price: 2799, was: null, flags: { isNewArrival: true } },
    { t: "Tailored Co-ord Set (demo)", s: "tailored-co-ord-set-demo", cat: "women-co-ords", g: "WOMEN", price: 7499, was: 8999, flags: { isBestSeller: true, isTrending: true, salesCount: 95 } },
  ];

  for (const [pi, it] of items.entries()) {
    if (await db.product.findUnique({ where: { slug: it.s } })) continue;
    const variants = colors.flatMap((c, ci) => sizes.map((sz, si) => ({
      sku: `JEV-DEMO-${pi + 1}-${c.name.slice(0, 2).toUpperCase()}-${sz}`, size: sz, colorName: c.name, colorHex: c.hex, stock: 8 + ((pi + ci + si) % 4) * 4,
    })));
    await db.product.create({
      data: {
        title: it.t, slug: it.s, description: "Demo product for local development. Not real inventory.",
        categoryId: subs[it.cat]!, brandId: brandJeeva.id, gender: it.g, price: it.price, compareAtPrice: it.was ?? undefined,
        taxRate: 12, hsnCode: "6205", status: "ACTIVE", badge: it.badge ?? null, isDemo: true,
        specs: { Fabric: "Demo fabric", Care: "Machine wash cold" }, tags: ["demo"],
        ...(it.flags as object), variants: { create: variants },
      },
    });
  }
  if (!(await db.product.findUnique({ where: { slug: "draft-item-demo" } }))) {
    await db.product.create({ data: { title: "Draft Item — must never be public (demo)", slug: "draft-item-demo", description: "Draft.", categoryId: subs["men-shirts"]!, price: 999, status: "DRAFT", isDemo: true } });
  }

  // ── Shipping & serviceability (editable in admin later) ──
  if ((await db.shippingMethod.count()) === 0) {
    await db.shippingMethod.createMany({ data: [
      { name: "Standard", price: 99, freeAbove: 2999, minDays: 4, maxDays: 7, sortOrder: 1 },
      { name: "Express", price: 199, minDays: 2, maxDays: 3, sortOrder: 2 },
    ] });
  }
  // A few sample PIN codes so serviceability checks work locally. Replace with real data or Shiprocket sync.
  for (const [pin, city, state, cod] of [["110001", "New Delhi", "Delhi", true], ["400001", "Mumbai", "Maharashtra", true], ["560001", "Bengaluru", "Karnataka", true], ["302001", "Jaipur", "Rajasthan", true], ["243001", "Bareilly", "Uttar Pradesh", false]] as const) {
    await db.pincodeServiceability.upsert({ where: { pincode: pin }, update: {}, create: { pincode: pin, city, state, codAvailable: cod, source: "MANUAL" } });
  }

  // ── Marketing, content, settings ──
  await db.coupon.upsert({
    where: { code: "WELCOME10" }, update: {},
    create: { code: "WELCOME10", type: "PERCENTAGE", value: 10, minOrder: 1999, maxDiscount: 1000, startsAt: new Date(), endsAt: new Date(Date.now() + 90 * 864e5), isDemo: true },
  });
  const settings: Record<string, unknown> = {
    store_name: "JEEVA", store_email: "support@your-domain.com", store_phone: "",
    cod_enabled: true, cod_max_amount: 10000, cod_fee: 50, return_window_days: 7,
    default_gst_rate: 12, low_stock_threshold: 5, dispatch_days: 2,
  };
  for (const [key, value] of Object.entries(settings))
    await db.siteSetting.upsert({ where: { key }, update: {}, create: { key, value: value as Prisma.InputJsonValue } });

  const placeholder = "Placeholder text for development. Replace with your own policy, reviewed by a qualified professional, before launch.";
  for (const [slug, title] of [["privacy-policy", "Privacy Policy"], ["terms", "Terms and Conditions"], ["shipping-return-policy", "Shipping and Return Policy"], ["about", "About JEEVA"]] as const)
    await db.cmsPage.upsert({ where: { slug }, update: {}, create: { slug, title, body: placeholder } });

  // Inventory: every seeded variant gets a default-warehouse row and an opening ledger entry,
  // so checkout holds and the ledger reconcile from the first order.
  const seedWarehouse =
    (await db.warehouse.findFirst({ where: { isDefault: true } })) ??
    (await db.warehouse.create({ data: { id: "wh_main_default", code: "MAIN", name: "Main warehouse", isDefault: true } }));
  for (const variant of await db.productVariant.findMany({ select: { id: true, stock: true, lowStockThreshold: true } })) {
    const existingRow = await db.variantWarehouseStock.findUnique({
      where: { variantId_warehouseId: { variantId: variant.id, warehouseId: seedWarehouse.id } },
      select: { id: true },
    });
    if (existingRow) continue;
    await db.variantWarehouseStock.create({
      data: { variantId: variant.id, warehouseId: seedWarehouse.id, onHand: variant.stock, reorderLevel: variant.lowStockThreshold },
    });
    if (variant.stock > 0) {
      await db.inventoryLedgerEntry.create({
        data: {
          warehouseId: seedWarehouse.id,
          variantId: variant.id,
          type: "OPENING_BALANCE",
          delta: variant.stock,
          previousOnHand: 0,
          newOnHand: variant.stock,
          reason: "Seed opening balance",
          idempotencyKey: `opening-balance:${variant.id}`,
        },
      });
    }
  }

  console.log("\nSeed complete. Demo account password is not displayed.");
  console.log("  owner@jeeva.local     SUPER_ADMIN");
  console.log("  manager@jeeva.local   ADMIN (Order Manager role, restricted)");
  console.log("  customer@jeeva.local  CUSTOMER\n");
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => db.$disconnect());
