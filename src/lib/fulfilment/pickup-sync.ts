import { db } from "@/lib/db";
import { isShiprocketConfigured, shiprocketRaw } from "@/lib/shiprocket";

// Reads the store's pickup locations from Shiprocket (read-only) and links each unlinked JEEVA
// pickup address to the matching Shiprocket location. Only unambiguous matches are saved.

export type ShiprocketLocation = { name: string; pin: string; city: string; line: string };

const text = (value: unknown) => (typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "");

export function parseShiprocketPickupLocations(data: unknown): ShiprocketLocation[] {
  const root = data as { data?: { shipping_address?: unknown }; shipping_address?: unknown } | null;
  const list = root?.data?.shipping_address ?? root?.shipping_address;
  if (!Array.isArray(list)) return [];
  return list.flatMap((entry) => {
    const row = (entry ?? {}) as Record<string, unknown>;
    const name = text(row.pickup_location);
    if (!name) return [];
    return [{ name, pin: text(row.pin_code), city: text(row.city).toLowerCase(), line: text(row.address).toLowerCase() }];
  });
}

export function pickMatch(address: { pincode: string; city: string; line1: string }, locations: ShiprocketLocation[]) {
  let candidates = locations.filter((loc) => loc.pin === address.pincode);
  if (candidates.length === 0) return { match: null, reason: "No Shiprocket pickup location has this pincode." } as const;
  if (candidates.length > 1) {
    const city = address.city.trim().toLowerCase();
    const byCity = candidates.filter((loc) => loc.city === city);
    if (byCity.length >= 1) candidates = byCity;
  }
  if (candidates.length > 1) {
    const line = address.line1.trim().toLowerCase().slice(0, 14);
    const byLine = candidates.filter((loc) => loc.line && line && (loc.line.includes(line) || line.includes(loc.line.slice(0, 14))));
    if (byLine.length === 1) return { match: byLine[0] ?? null, reason: null } as const;
    return { match: null, reason: "Several Shiprocket locations match this pincode. Link it manually." } as const;
  }
  return { match: candidates[0] ?? null, reason: null } as const;
}

export async function linkShiprocketPickupLocations(actorId: string) {
  if (!isShiprocketConfigured()) throw new Error("Shiprocket is not configured on this server.");

  const raw = await shiprocketRaw("/settings/company/pickup");
  if (!raw.ok) {
    const message = (raw.data as { message?: unknown } | null)?.message;
    throw new Error(typeof message === "string" ? message : "Shiprocket did not return pickup locations.");
  }
  const locations = parseShiprocketPickupLocations(raw.data);

  const unlinked = await db.pickupAddress.findMany({
    where: { isActive: true, sellerId: { not: null }, OR: [{ shiprocketPickupLocation: null }, { shiprocketPickupLocation: "" }] },
    select: { id: true, label: true, pincode: true, city: true, line1: true },
  });

  const linked: { id: string; label: string; location: string }[] = [];
  const unmatched: { id: string; label: string; pincode: string; reason: string }[] = [];
  for (const address of unlinked) {
    const { match, reason } = pickMatch(address, locations);
    if (match) {
      await db.pickupAddress.update({ where: { id: address.id }, data: { shiprocketPickupLocation: match.name } });
      linked.push({ id: address.id, label: address.label, location: match.name });
    } else {
      unmatched.push({ id: address.id, label: address.label, pincode: address.pincode, reason: reason ?? "No match." });
    }
  }

  await db.auditLog.create({
    data: {
      actorId,
      action: "SHIPROCKET_PICKUP_LINKED",
      entity: "PickupAddress",
      entityId: "bulk-sync",
      after: { linked, unmatched: unmatched.map((u) => ({ id: u.id, pincode: u.pincode })) },
    },
  });

  return {
    shiprocketLocations: locations.map((loc) => loc.name),
    linked,
    unmatched,
    alreadyLinked: unlinked.length === 0,
  };
}

// Creates a missing pickup location in Shiprocket from the JEEVA address, then saves the nickname locally.
// Writes to Shiprocket follow the SHIPROCKET_BOOKING_DISABLED switch; while it is on, nothing is sent.
function nicknameFor(label: string, pincode: string) {
  const base = label.replace(/[^A-Za-z0-9 ]/g, "").trim().replace(/\s+/g, "-").slice(0, 36) || "Pickup";
  return `JEEVA-${base}-${pincode}`;
}

export async function createShiprocketPickupLocations(actorId: string, onlyId?: string) {
  if (!isShiprocketConfigured()) throw new Error("Shiprocket is not configured on this server.");

  const addresses = await db.pickupAddress.findMany({
    where: {
      isActive: true,
      sellerId: { not: null },
      ...(onlyId ? { id: onlyId } : {}),
      OR: [{ shiprocketPickupLocation: null }, { shiprocketPickupLocation: "" }],
    },
    select: { id: true, label: true, contactName: true, phone: true, email: true, line1: true, line2: true, city: true, state: true, country: true, pincode: true },
  });

  const created: { id: string; label: string; location: string }[] = [];
  const failed: { id: string; label: string; reason: string }[] = [];
  for (const address of addresses) {
    const location = nicknameFor(address.label, address.pincode);
    const body = {
      pickup_location: location,
      name: address.contactName,
      email: address.email || process.env.OWNER_EMAIL || "",
      phone: address.phone.replace(/\D/g, "").slice(-10),
      address: address.line1,
      address_2: address.line2 ?? "",
      city: address.city,
      state: address.state,
      country: address.country || "India",
      pin_code: address.pincode,
    };
    const raw = await shiprocketRaw("/settings/company/addpickup", { method: "POST", body: JSON.stringify(body) });
    if (!raw.ok) {
      const message = (raw.data as { message?: unknown } | null)?.message;
      failed.push({ id: address.id, label: address.label, reason: typeof message === "string" ? message : "Shiprocket did not accept this address." });
      continue;
    }
    await db.pickupAddress.update({ where: { id: address.id }, data: { shiprocketPickupLocation: location } });
    created.push({ id: address.id, label: address.label, location });
  }

  await db.auditLog.create({
    data: {
      actorId,
      action: "SHIPROCKET_PICKUP_CREATED",
      entity: "PickupAddress",
      entityId: onlyId ?? "bulk-create",
      after: { created: created.map((c) => c.location), failed: failed.map((f) => f.id) },
    },
  });

  return { created, failed, considered: addresses.length };
}
