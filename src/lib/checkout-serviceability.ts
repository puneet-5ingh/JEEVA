import { db } from "@/lib/db";
import { getShiprocketCourierServiceability } from "@/lib/shiprocket";

type CheckoutServiceabilityInput = {
  deliveryPostcode: string;
  weightKg: number;
  declaredValue: number;
};

type CheckoutServiceabilityResult = {
  pincode: string;
  serviceable: boolean;
  codAvailable: boolean;
};

function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value === "object" && value !== null) {
    return value as Record<string, unknown>;
  }

  return {};
}

function hasAvailableCouriers(response: unknown): boolean {
  const root = asRecord(response);
  const data = asRecord(root.data);

  const couriers = Array.isArray(data.available_courier_companies)
    ? data.available_courier_companies
    : Array.isArray(root.available_courier_companies)
      ? root.available_courier_companies
      : [];

  return couriers.length > 0;
}

export async function checkCheckoutServiceability(
  input: CheckoutServiceabilityInput,
): Promise<CheckoutServiceabilityResult> {
  if (!/^[1-9]\d{5}$/.test(input.deliveryPostcode)) {
    throw new Error("Enter a valid delivery PIN code.");
  }

  if (!Number.isFinite(input.weightKg) || input.weightKg <= 0) {
    throw new Error("Invalid parcel weight.");
  }

  if (!Number.isFinite(input.declaredValue) || input.declaredValue <= 0) {
    throw new Error("Invalid shipment value.");
  }

  const pickupAddress = await db.pickupAddress.findFirst({
    where: {
      isActive: true,
      isDefault: true,
    },
    select: {
      pincode: true,
    },
  });

  if (!pickupAddress) {
    throw new Error(
      "JEEVA default active pickup address is not configured.",
    );
  }

  const baseInput = {
    pickupPostcode: pickupAddress.pincode,
    deliveryPostcode: input.deliveryPostcode,
    weightKg: input.weightKg,
    declaredValue: input.declaredValue,
  };

  const prepaidResponse = await getShiprocketCourierServiceability({
    ...baseInput,
    cod: false,
  });

  const serviceable = hasAvailableCouriers(prepaidResponse);

  let codAvailable = false;

  if (serviceable) {
    try {
      const codResponse = await getShiprocketCourierServiceability({
        ...baseInput,
        cod: true,
      });

      codAvailable = hasAvailableCouriers(codResponse);
    } catch (error) {
      console.error("Shiprocket COD availability check failed:", error);
    }
  }

  await db.pincodeServiceability.upsert({
    where: {
      pincode: input.deliveryPostcode,
    },
    create: {
      pincode: input.deliveryPostcode,
      isServiceable: serviceable,
      codAvailable,
      source: "SHIPROCKET",
    },
    update: {
      isServiceable: serviceable,
      codAvailable,
      source: "SHIPROCKET",
    },
  });

  return {
    pincode: input.deliveryPostcode,
    serviceable,
    codAvailable,
  };
}
