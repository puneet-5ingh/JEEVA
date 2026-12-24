import { db } from "@/lib/db";
import { getShiprocketCourierServiceability, isShiprocketConfigured } from "@/lib/shiprocket";
import { pickString } from "@/lib/fulfilment/shiprocket-payload";
import { couriers, fastestDays, isLiveServiceabilityEnabled } from "@/lib/checkout-serviceability";

export type RouteResult = { serviceable: boolean; codAvailable: boolean; etaDays: number | null; city: string | null; state: string | null };
export type DeliveryAnswer = RouteResult & { source: "SHIPROCKET" | "LIST"; pickupPincode: string | null };

// One pickup → delivery PIN answer from Shiprocket is reused for 6 hours, so repeat checks do not hit the courier API.
const TTL_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; value: RouteResult }>();

/** Live courier check for one route (prepaid, then COD). Cached for 6 hours. Throws if Shiprocket cannot be reached. */
export async function liveRoute(pickupPincode: string, deliveryPincode: string, weightKg = 0.5, declaredValue = 1000): Promise<RouteResult> {
  const key = `${pickupPincode}>${deliveryPincode}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const base = { pickupPostcode: pickupPincode, deliveryPostcode: deliveryPincode, weightKg: Math.max(0.05, weightKg), declaredValue: Math.max(1, declaredValue) };
  const prepaid = couriers(await getShiprocketCourierServiceability({ ...base, cod: false }));
  let cod: ReturnType<typeof couriers> = [];
  if (prepaid.length) {
    try { cod = couriers(await getShiprocketCourierServiceability({ ...base, cod: true })); } catch (error) { console.error("Shiprocket COD check failed:", error); }
  }
  const value: RouteResult = {
    serviceable: prepaid.length > 0,
    codAvailable: cod.length > 0,
    etaDays: fastestDays(prepaid),
    city: pickString(prepaid[0], "city"),
    state: pickString(prepaid[0], "state"),
  };
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 3000) for (const [k, v] of cache) if (Date.now() - v.at >= TTL_MS) cache.delete(k);
  return value;
}

/** Default pickup PIN (the owner's warehouse), used when a product has no pickup of its own. */
export async function defaultPickupPincode() {
  const row = (await db.pickupAddress.findFirst({ where: { isActive: true, isDefault: true, sellerId: null }, select: { pincode: true } })) ?? (await db.pickupAddress.findFirst({ where: { isActive: true, isDefault: true }, select: { pincode: true } }));
  return row?.pincode ?? null;
}

/**
 * Where a product ships from: its own pickup address; else its seller's active pickup address (the seller's
 * default first); else the store's main pickup. Marketplace parcels always leave from the seller.
 */
export async function pickupPincodeFor(product: { sellerId?: string | null; pickupAddress?: { pincode: string; isActive: boolean } | null } | null) {
  if (product?.pickupAddress?.isActive) return product.pickupAddress.pincode;
  if (product?.sellerId) {
    const sellerPickup = await db.pickupAddress.findFirst({ where: { sellerId: product.sellerId, isActive: true }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }], select: { pincode: true } });
    if (sellerPickup) return sellerPickup.pincode;
  }
  return defaultPickupPincode();
}

/**
 * Product page answer for "will this reach my PIN?". With live checks on it asks Shiprocket for this
 * product's own pickup address; otherwise (or if Shiprocket fails) it reads the saved list. The owner's
 * overrides always win: a blocked PIN is never served, a no-COD PIN is prepaid only.
 */
export async function productDelivery(productId: string | null, pincode: string, options: { record?: boolean } = {}): Promise<DeliveryAnswer> {
  const record = options.record ?? true;
  const saved = await db.pincodeServiceability.findUnique({ where: { pincode }, select: { isServiceable: true, codAvailable: true, etaDays: true, city: true, state: true, source: true } });
  if (saved?.source === "OWNER_BLOCKED") return { serviceable: false, codAvailable: false, etaDays: null, city: saved.city, state: saved.state, source: "LIST", pickupPincode: null };
  const noCod = saved?.source === "OWNER_NO_COD";

  if (isLiveServiceabilityEnabled()) {
    const product = productId
      ? await db.product.findUnique({ where: { id: productId }, select: { price: true, weightGrams: true, sellerId: true, pickupAddress: { select: { pincode: true, isActive: true } } } })
      : null;
    const pickup = await pickupPincodeFor(product);
    if (pickup) {
      try {
        const live = await liveRoute(pickup, pincode, (product?.weightGrams || 400) / 1000, Number(product?.price ?? 1000));
        // Keep the latest answer for the admin coverage page (never over an owner override).
        if (!noCod && record) {
          await db.pincodeServiceability.upsert({
            where: { pincode },
            create: { pincode, isServiceable: live.serviceable, codAvailable: live.codAvailable, etaDays: live.etaDays, city: live.city, state: live.state, source: "SHIPROCKET" },
            update: { isServiceable: live.serviceable, codAvailable: live.codAvailable, etaDays: live.etaDays, ...(live.city ? { city: live.city } : {}), ...(live.state ? { state: live.state } : {}), source: "SHIPROCKET" },
          }).catch(() => undefined);
        }
        return { ...live, codAvailable: noCod ? false : live.codAvailable, source: "SHIPROCKET", pickupPincode: pickup };
      } catch (error) {
        console.error("Live delivery check failed; using the saved list:", error);
      }
    }
  }

  if (!saved) {
    if (!record) return { serviceable: false, codAvailable: false, etaDays: null, city: null, state: null, source: "LIST", pickupPincode: null };
    // Note the demand so the owner sees which areas customers ask for.
    await db.pincodeServiceability.upsert({ where: { pincode }, create: { pincode, isServiceable: false, codAvailable: false, source: "CUSTOMER_ENTRY" }, update: {} }).catch(() => undefined);
    return { serviceable: false, codAvailable: false, etaDays: null, city: null, state: null, source: "LIST", pickupPincode: null };
  }
  return { serviceable: saved.isServiceable, codAvailable: saved.isServiceable && saved.codAvailable && !noCod, etaDays: saved.etaDays, city: saved.city, state: saved.state, source: "LIST", pickupPincode: null };
}

export function liveStatus() {
  return { enabled: isLiveServiceabilityEnabled(), configured: isShiprocketConfigured() };
}
