import { db } from "@/lib/db";
import { getShiprocketCourierServiceability, isShiprocketConfigured } from "@/lib/shiprocket";
import { pick, pickString } from "@/lib/fulfilment/shiprocket-payload";

export type OriginCheck = {
  pickupPincode: string;
  serviceable: boolean;
  codAvailable: boolean;
  etaDays: number | null;
};

export type CheckoutServiceabilityResult = {
  pincode: string;
  serviceable: boolean;
  codAvailable: boolean;
  etaDays: number | null;
  city: string | null;
  state: string | null;
  origins: OriginCheck[];
  source: "SHIPROCKET";
};

type Courier = { etd_hours?: unknown; estimated_delivery_days?: unknown; cod?: unknown; blocked?: unknown; city?: unknown; state?: unknown };

export function couriers(response: unknown): Courier[] {
  const list = pick(response, "data", "available_courier_companies") ?? pick(response, "available_courier_companies");
  if (!Array.isArray(list)) return [];
  // Exclude couriers the account has blocked.
  return (list as Courier[]).filter((courier) => Number(courier.blocked ?? 0) !== 1);
}

export function fastestDays(list: Courier[]): number | null {
  const days = list
    .map((courier) => Number(courier.estimated_delivery_days))
    .filter((value) => Number.isFinite(value) && value > 0);
  return days.length ? Math.min(...days) : null;
}

/**
 * Check every pickup origin in the bag against the delivery PIN using live
 * Shiprocket serviceability. A parcel route that cannot be confirmed makes
 * the whole order unserviceable (fail closed). The combined result is cached
 * in PincodeServiceability so the order transaction can re-check it.
 */
export async function checkCheckoutServiceability(input: {
  deliveryPostcode: string;
  /** One entry per pickup origin in the bag. */
  parcels: { pickupPincode: string; weightKg: number; declaredValue: number }[];
}): Promise<CheckoutServiceabilityResult> {
  if (!/^[1-9]\d{5}$/.test(input.deliveryPostcode)) throw new Error("Enter a valid delivery PIN code.");
  if (input.parcels.length === 0) throw new Error("No parcels to check.");

  const origins: OriginCheck[] = [];
  let city: string | null = null;
  let state: string | null = null;

  for (const parcel of input.parcels) {
    const base = {
      pickupPostcode: parcel.pickupPincode,
      deliveryPostcode: input.deliveryPostcode,
      weightKg: Math.max(0.05, parcel.weightKg),
      declaredValue: Math.max(1, parcel.declaredValue),
    };
    const prepaid = couriers(await getShiprocketCourierServiceability({ ...base, cod: false }));
    let codList: Courier[] = [];
    if (prepaid.length > 0) {
      try {
        codList = couriers(await getShiprocketCourierServiceability({ ...base, cod: true }));
      } catch (error) {
        console.error("Shiprocket COD availability check failed:", error);
      }
    }
    city ??= pickString(prepaid[0], "city");
    state ??= pickString(prepaid[0], "state");
    origins.push({
      pickupPincode: parcel.pickupPincode,
      serviceable: prepaid.length > 0,
      codAvailable: codList.length > 0,
      etaDays: fastestDays(prepaid),
    });
  }

  const serviceable = origins.every((origin) => origin.serviceable);
  const codAvailable = serviceable && origins.every((origin) => origin.codAvailable);
  // The slowest parcel decides the order ETA.
  const etas = origins.map((origin) => origin.etaDays).filter((value): value is number => value !== null);
  const etaDays = serviceable && etas.length ? Math.max(...etas) : null;

  // The owner's overrides win over the courier answer: a blocked PIN stays blocked, a no-COD PIN stays prepaid only.
  const existing = await db.pincodeServiceability.findUnique({ where: { pincode: input.deliveryPostcode }, select: { source: true } });
  if (existing?.source === "OWNER_BLOCKED") {
    return { pincode: input.deliveryPostcode, serviceable: false, codAvailable: false, etaDays: null, city, state, origins, source: "SHIPROCKET" };
  }
  const noCod = existing?.source === "OWNER_NO_COD";
  const finalCod = noCod ? false : codAvailable;
  await db.pincodeServiceability.upsert({
    where: { pincode: input.deliveryPostcode },
    create: { pincode: input.deliveryPostcode, isServiceable: serviceable, codAvailable: finalCod, etaDays, city, state, source: "SHIPROCKET" },
    update: { isServiceable: serviceable, codAvailable: finalCod, etaDays, ...(city ? { city } : {}), ...(state ? { state } : {}), ...(noCod ? {} : { source: "SHIPROCKET" }) },
  });

  return { pincode: input.deliveryPostcode, serviceable, codAvailable: finalCod, etaDays, city, state, origins, source: "SHIPROCKET" };
}

/**
 * Live serviceability is used only when explicitly enabled (after the owner
 * has registered pickup locations and verified credentials). Otherwise the
 * owner-maintained PincodeServiceability table remains the source of truth.
 */
export function isLiveServiceabilityEnabled(): boolean {
  return process.env.SHIPROCKET_LIVE_SERVICEABILITY?.trim().toLowerCase() === "true" && isShiprocketConfigured();
}
