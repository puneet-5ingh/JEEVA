import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getOwnerSession } from "@/lib/owner-auth";
import { defaultPolicy, POLICY_SLUGS } from "@/lib/policies";
import StoreSettingsClient from "@/components/admin/StoreSettingsClient";

export const metadata = { title: "Store settings" };

export const dynamic = "force-dynamic";

export default async function StoreSettingsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  if (!(await getOwnerSession())) redirect("/admin/login?next=%2Fadmin%2Fstore-settings");
  const q = ((await searchParams).q ?? "").trim().slice(0, 60);
  const where = q
    ? { OR: [{ pincode: { startsWith: q } }, { city: { contains: q, mode: "insensitive" as const } }, { state: { contains: q, mode: "insensitive" as const } }] }
    : {};
  const [pins, pinCount, methods, pages] = await Promise.all([
    db.pincodeServiceability.findMany({ where, orderBy: [{ updatedAt: "desc" }, { pincode: "asc" }], take: 200 }),
    db.pincodeServiceability.count(),
    db.shippingMethod.findMany({ orderBy: { sortOrder: "asc" } }),
    db.cmsPage.findMany({ where: { slug: { in: [...POLICY_SLUGS] } } }),
  ]);
  return (
    <StoreSettingsClient
      query={q}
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
