/**
 * Idempotent JEEVA storefront category setup.
 * Safe for local/staging databases; refuses to run in production.
 * Existing Men/Women categories are re-parented under Fashion, preserving product links.
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run category setup in production.");
  }

  const roots = [
    ["Fashion", "fashion", 1],
    ["Electronics", "electronics", 2],
    ["Home & Living", "home-living", 3],
    ["Beauty", "beauty", 4],
    ["Bags & Luggage", "bags-luggage", 5],
    ["Jewellery", "jewellery", 6],
    ["Sports & Fitness", "sports-fitness", 7],
    ["Gifts & Lifestyle", "gifts-lifestyle", 8],
  ] as const;

  const rootIds = new Map<string, string>();
  for (const [name, slug, sortOrder] of roots) {
    const category = await db.category.upsert({
      where: { slug },
      update: { name, parentId: null, sortOrder, isActive: true },
      create: { name, slug, sortOrder, isActive: true },
    });
    rootIds.set(slug, category.id);
  }

  const children = [
    ["Men", "men", "fashion", 1],
    ["Women", "women", "fashion", 2],
    ["Kids", "kids", "fashion", 3],
    ["Footwear", "footwear", "fashion", 4],
    ["Accessories", "accessories", "fashion", 5],
    ["Mobiles", "mobiles", "electronics", 1],
    ["Computers", "computers", "electronics", 2],
    ["Audio", "audio", "electronics", 3],
    ["Gadgets", "gadgets", "electronics", 4],
    ["Decor", "decor", "home-living", 1],
    ["Furniture", "furniture", "home-living", 2],
    ["Kitchen", "kitchen", "home-living", 3],
    ["Lighting", "lighting", "home-living", 4],
    ["Skincare", "skincare", "beauty", 1],
    ["Haircare", "haircare", "beauty", 2],
    ["Makeup", "makeup", "beauty", 3],
    ["Backpacks", "backpacks", "bags-luggage", 1],
    ["Handbags", "handbags", "bags-luggage", 2],
    ["Travel Bags", "travel-bags", "bags-luggage", 3],
    ["Men", "jewellery-men", "jewellery", 1],
    ["Women", "jewellery-women", "jewellery", 2],
    ["Watches", "watches", "jewellery", 3],
    ["Gym", "gym", "sports-fitness", 1],
    ["Outdoor", "outdoor", "sports-fitness", 2],
    ["Sportswear", "sportswear", "sports-fitness", 3],
    ["Gifts", "gifts", "gifts-lifestyle", 1],
    ["Personalised", "personalised", "gifts-lifestyle", 2],
    ["Lifestyle", "lifestyle", "gifts-lifestyle", 3],
  ] as const;

  for (const [name, slug, parentSlug, sortOrder] of children) {
    const parentId = rootIds.get(parentSlug);
    if (!parentId) throw new Error(`Missing parent category: ${parentSlug}`);
    await db.category.upsert({
      where: { slug },
      update: { name, parentId, sortOrder, isActive: true },
      create: { name, slug, parentId, sortOrder, isActive: true },
    });
  }

  console.log("JEEVA categories created/updated successfully.");
  console.log("Sale remains a dynamic discount navigation menu, not a stored product category.");
}

main()
  .catch((error) => {
    console.error("Category setup failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => db.$disconnect());
