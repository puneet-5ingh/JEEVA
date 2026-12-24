import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { defaultPolicy, POLICY_SLUGS } from "@/lib/policies";
import StoreSettingsClient from "@/components/admin/StoreSettingsClient";
import { liveStatus } from "@/lib/delivery-live";

export const metadata = { title: "Store settings" };

export const dynamic = "force-dynamic";

export default async function StoreSettingsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Fstore-settings");
  const q = ((await searchParams).q ?? "").trim().slice(0, 60);
  const where = q
    ? { OR: [{ pincode: { startsWith: q } }, { city: { contains: q, mode: "insensitive" as const } }, { state: { contains: q, mode: "insensitive" as const } }] }
    : {};
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const row = { pincode: true, city: true, state: true, isServiceable: true, codAvailable: true, etaDays: true, source: true, updatedAt: true } as const;
  const [pins, pinCount, methods, pages, bySource, demand, recent, overrides, pickups] = await Promise.all([
    db.pincodeServiceability.findMany({ where, orderBy: [{ updatedAt: "desc" }, { pincode: "asc" }], take: 200 }),
    db.pincodeServiceability.count(),
    db.shippingMethod.findMany({ orderBy: { sortOrder: "asc" } }),
    db.cmsPage.findMany({ where: { slug: { in: [...POLICY_SLUGS] } } }),
    db.pincodeServiceability.groupBy({ by: ["source", "isServiceable"], _count: { _all: true } }),
    db.pincodeServiceability.findMany({ where: { source: "CUSTOMER_ENTRY", isServiceable: false }, orderBy: { updatedAt: "desc" }, take: 24, select: row }),
    db.pincodeServiceability.findMany({ where: { source: "SHIPROCKET", updatedAt: { gte: since } }, orderBy: { updatedAt: "desc" }, take: 24, select: row }),
    db.pincodeServiceability.findMany({ where: { source: { in: ["OWNER_BLOCKED", "OWNER_NO_COD"] } }, orderBy: { updatedAt: "desc" }, take: 100, select: row }),
    db.pickupAddress.findMany({ where: { isActive: true }, select: { pincode: true, isDefault: true, sellerId: true } }),
  ]);
  const count = (source: string, served?: boolean) => bySource.filter((g) => g.source === source && (served === undefined || g.isServiceable === served)).reduce((n, g) => n + g._count._all, 0);
  const toRow = (p: (typeof demand)[number]) => ({ pincode: p.pincode, city: p.city, state: p.state, isServiceable: p.isServiceable, codAvailable: p.codAvailable, etaDays: p.etaDays, source: p.source, updatedAt: p.updatedAt.toISOString() });
  const coverage = {
    ...liveStatus(),
    defaultPickup: pickups.find((p) => p.isDefault && !p.sellerId)?.pincode ?? pickups.find((p) => p.isDefault)?.pincode ?? null,
    pickupCount: pickups.length,
    liveServed: count("SHIPROCKET", true),
    liveNotServed: count("SHIPROCKET", false),
    manualServed: count("MANUAL", true),
    demandCount: count("CUSTOMER_ENTRY", false),
    demand: demand.map(toRow),
    recent: recent.map(toRow),
    overrides: overrides.map(toRow),
  };
  return (
    <StoreSettingsClient
      query={q}
      coverage={coverage}
      pinCount={pinCount}
      pins={pins.map((p) => ({ pincode: p.pincode, city: p.city, state: p.state, isServiceable: p.isServiceable, codAvailable: p.codAvailable, etaDays: p.etaDays, source: p.source }))}
      methods={methods.map((m) => ({ id: m.id, name: m.name, price: m.price.toString(), freeAbove: m.freeAbove?.toString() ?? null, minDays: m.minDays, maxDays: m.maxDays, isActive: m.isActive, sortOrder: m.sortOrder }))}
      policies={POLICY_SLUGS.map((slug) => {
        const saved = pages.find((p) => p.slug === slug);
        const fallback = defaultPolicy(slug);
        return { slug, title: saved?.title || fallback.title, body: saved?.body || fallback.body, customised: Boolean(saved) };
      })}
    />
  );
}
