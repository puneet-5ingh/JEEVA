import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { toPaise } from "@/lib/money";
import { isShiprocketConfigured, shiprocketRaw } from "@/lib/shiprocket";
import { pick, pickString, providerErrorMessage, validateDimensions } from "@/lib/fulfilment/shiprocket-payload";
import { mapCourierStatus } from "@/lib/fulfilment/tracking-status";
import { parseProviderDate } from "@/lib/fulfilment/tracking-sync";

/**
 * Reverse pickup (customer → JEEVA/supplier origin) for an approved return.
 *
 * Mirrors forward booking safety rules:
 *  - intent row (unique channelOrderId) is persisted before the provider call;
 *  - an unclear reply becomes UNCERTAIN and is reconciled by channel id before retry;
 *  - ReturnRequest moves APPROVED → IN_TRANSIT only on a courier pickup scan,
 *    and IN_TRANSIT → RECEIVED only on courier delivery to origin. Inspection,
 *    restock and refunds stay manual (owner decision).
 *
 * Request/response field names follow Shiprocket's documented
 * POST /orders/create/return and must be confirmed on a real account.
 */

export type ReturnPickupResult = { ok: boolean; message: string; state?: string | null };

const PICKUP_STATE_RANK: Record<string, number> = {
  CREATING: 0, UNCERTAIN: 0, CREATED: 1, AWB_ASSIGNED: 2, PICKED_UP: 3, IN_TRANSIT: 4, DELIVERED: 5,
};

function addr(json: Prisma.JsonValue, key: string): string {
  if (json && typeof json === "object" && !Array.isArray(json)) {
    const value = (json as Record<string, unknown>)[key];
    return typeof value === "string" ? value : "";
  }
  return "";
}

function istTimestamp(date: Date): string {
  return new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 16).replace("T", " ");
}

export function returnChannelOrderId(orderNumber: string, returnId: string, generation: number): string {
  return `RET-${orderNumber}-${returnId.slice(-6)}-${generation}`.replace(/[^A-Za-z0-9-]/g, "").slice(0, 50);
}

/** Map a courier label to the reverse-pickup state (never backwards). */
export function nextReturnPickupState(current: string, label: string): string | null {
  const mapped = mapCourierStatus(label);
  if (mapped.kind !== "status") return null;
  const target =
    mapped.status === "PICKED_UP" ? "PICKED_UP"
    : mapped.status === "IN_TRANSIT" || mapped.status === "OUT_FOR_DELIVERY" ? "IN_TRANSIT"
    // On a reverse pickup, RTO means the item went back to the customer: never "received".
    : mapped.status === "DELIVERED" ? "DELIVERED"
    : mapped.status === "CANCELLED" ? "CANCELLED"
    : null;
  if (!target) return null;
  if (current === "DELIVERED" || current === "CANCELLED" || current === "FAILED") return null;
  if (target === "CANCELLED") return (PICKUP_STATE_RANK[current] ?? 0) < 3 ? "CANCELLED" : null;
  return (PICKUP_STATE_RANK[target] ?? 0) > (PICKUP_STATE_RANK[current] ?? 0) ? target : null;
}

async function loadReturn(returnId: string) {
  return db.returnRequest.findUnique({
    where: { id: returnId },
    include: {
      pickup: true,
      orderItem: {
        include: {
          product: { select: { weightGrams: true, hsnCode: true, pickupAddress: true } },
          shipmentItems: { include: { shipment: { include: { pickupAddress: true } } } },
          order: { select: { id: true, orderNumber: true, email: true, phone: true, shippingAddress: true, isDemo: true } },
        },
      },
    },
  });
}

async function findProviderReturn(channelOrderId: string) {
  const res = await shiprocketRaw(`/orders?search=${encodeURIComponent(channelOrderId)}&per_page=10`, { method: "GET" });
  if (!res.ok) throw new Error(res.uncertain ? "Shiprocket could not be reached to reconcile. Try again shortly." : providerErrorMessage(res.data, "Reconcile lookup failed."));
  const list = pick(res.data, "data");
  if (!Array.isArray(list)) return null;
  for (const row of list) {
    if (pickString(row, "channel_order_id") !== channelOrderId) continue;
    return {
      providerOrderId: pickString(row, "id"),
      providerShipmentId: pickString(row, "shipments", 0, "id"),
      awb: pickString(row, "shipments", 0, "awb"),
      courier: pickString(row, "shipments", 0, "courier"),
    };
  }
  return null;
}

/** Assign (or retry assigning) the reverse AWB. Leaves CREATED on an unclear reply. */
async function assignReturnAwb(pickupId: string, providerShipmentId: string): Promise<ReturnPickupResult> {
  const awbRes = await shiprocketRaw("/courier/assign/awb", {
    method: "POST",
    body: JSON.stringify({ shipment_id: Number(providerShipmentId), is_return: 1 }),
  });
  const awb = pickString(awbRes.data, "response", "data", "awb_code");
  if (awb) {
    await db.returnPickup.updateMany({
      where: { id: pickupId, trackingNumber: null },
      data: {
        trackingNumber: awb,
        courier: pickString(awbRes.data, "response", "data", "courier_name"),
        trackingUrl: `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`,
        state: "AWB_ASSIGNED",
        lastProviderError: null,
      },
    });
    return { ok: true, state: "AWB_ASSIGNED", message: `Reverse pickup AWB ${awb} assigned.` };
  }
  const message = providerErrorMessage(awbRes.data, "AWB not assigned yet. Click “Assign AWB” again shortly.");
  await db.returnPickup.update({ where: { id: pickupId }, data: { lastProviderError: message } });
  return { ok: false, state: "CREATED", message };
}

/** Create (or resume) the reverse pickup for an APPROVED return. */
export async function createReturnPickup(input: {
  returnId: string;
  actorId: string;
  weightGrams?: number;
  lengthCm?: number;
  breadthCm?: number;
  heightCm?: number;
}): Promise<ReturnPickupResult> {
  if (!isShiprocketConfigured()) return { ok: false, message: "Shiprocket is not configured." };
  const ret = await loadReturn(input.returnId);
  if (!ret) return { ok: false, message: "Return not found." };
  if (ret.orderItem.order.isDemo) return { ok: false, message: "Demo orders never get real courier pickups." };
  if (ret.status !== "APPROVED") return { ok: false, message: "Approve the return before scheduling a reverse pickup." };

  const existing = ret.pickup;
  if (existing?.state === "CREATED" && !existing.trackingNumber && existing.providerShipmentId) {
    return assignReturnAwb(existing.id, existing.providerShipmentId);
  }
  if (existing && !["UNCERTAIN", "CREATING", "FAILED", "CANCELLED"].includes(existing.state)) {
    return { ok: true, state: existing.state, message: `Reverse pickup already booked${existing.trackingNumber ? ` (AWB ${existing.trackingNumber})` : ""}.` };
  }

  // Reconcile an unclear previous attempt before creating anything new.
  if (existing && (existing.state === "UNCERTAIN" || existing.state === "CREATING")) {
    try {
      const found = await findProviderReturn(existing.channelOrderId);
      if (found?.providerOrderId) {
        await db.returnPickup.update({
          where: { id: existing.id },
          data: {
            providerOrderId: found.providerOrderId,
            providerShipmentId: found.providerShipmentId,
            trackingNumber: found.awb,
            courier: found.courier,
            trackingUrl: found.awb ? `https://shiprocket.co/tracking/${encodeURIComponent(found.awb)}` : null,
            state: found.awb ? "AWB_ASSIGNED" : "CREATED",
            lastProviderError: null,
          },
        });
        return { ok: true, state: found.awb ? "AWB_ASSIGNED" : "CREATED", message: "Existing reverse pickup found at Shiprocket and linked." };
      }
    } catch (error) {
      return { ok: false, state: existing.state, message: error instanceof Error ? error.message : "Reconcile failed." };
    }
  }

  // Origin = where the item was shipped from (pickup snapshot of its parcel), else product pickup address.
  const forwardParcel = ret.orderItem.shipmentItems.find((link) => link.shipment.pickupAddress)?.shipment;
  const origin = forwardParcel?.pickupAddress ?? ret.orderItem.product.pickupAddress;
  if (!origin) return { ok: false, message: "No return destination (pickup address) is mapped for this item." };

  const ship = ret.orderItem.order.shippingAddress;
  const phone = (addr(ship, "phone") || ret.orderItem.order.phone || "").replace(/\D/g, "").slice(-10);
  if (!/^[6-9]\d{9}$/.test(phone)) return { ok: false, message: "Customer phone number is missing or invalid." };
  const pincode = addr(ship, "pincode");
  if (!/^[1-9]\d{5}$/.test(pincode)) return { ok: false, message: "Customer PIN code is invalid." };

  const dims = {
    weightGrams: input.weightGrams ?? Math.max(50, (ret.orderItem.product.weightGrams || 400) * ret.quantity),
    lengthCm: input.lengthCm ?? 30,
    breadthCm: input.breadthCm ?? 25,
    heightCm: input.heightCm ?? 5,
  };
  const dimError = validateDimensions(dims);
  if (dimError) return { ok: false, message: dimError };

  // UNCERTAIN/CREATING that reconcile did not find: resend the SAME channel id
  // (Shiprocket rejects a real duplicate, which we then treat as UNCERTAIN).
  // FAILED/CANCELLED: start the next stored generation.
  const sameAttempt = existing && (existing.state === "UNCERTAIN" || existing.state === "CREATING");
  const generation = !existing ? 1 : sameAttempt ? existing.generation : existing.generation + 1;
  const channelOrderId = sameAttempt ? existing.channelOrderId : returnChannelOrderId(ret.orderItem.order.orderNumber, ret.id, generation);
  const unitRupees = toPaise(ret.orderItem.unitPrice) / 100;
  const fullName = addr(ship, "fullName") || "Customer";

  const payload = {
    order_id: channelOrderId,
    order_date: istTimestamp(new Date()),
    pickup_customer_name: fullName,
    pickup_last_name: "",
    pickup_address: addr(ship, "line1"),
    pickup_address_2: [addr(ship, "line2"), addr(ship, "landmark")].filter(Boolean).join(", "),
    pickup_city: addr(ship, "city"),
    pickup_state: addr(ship, "state"),
    pickup_country: "India",
    pickup_pincode: pincode,
    pickup_email: ret.orderItem.order.email,
    pickup_phone: phone,
    shipping_customer_name: origin.contactName,
    shipping_last_name: "",
    shipping_address: origin.line1,
    shipping_address_2: [origin.line2, origin.landmark].filter(Boolean).join(", "),
    shipping_city: origin.city,
    shipping_state: origin.state,
    shipping_country: "India",
    shipping_pincode: origin.pincode,
    shipping_email: origin.email || process.env.OWNER_EMAIL || ret.orderItem.order.email,
    shipping_phone: origin.phone.replace(/\D/g, "").slice(-10),
    order_items: [{
      name: ret.orderItem.titleSnapshot.slice(0, 200),
      sku: ret.orderItem.skuSnapshot,
      units: ret.quantity,
      selling_price: unitRupees,
      discount: 0,
      ...(ret.orderItem.product.hsnCode ? { hsn: ret.orderItem.product.hsnCode } : {}),
    }],
    payment_method: "Prepaid",
    sub_total: Math.round(unitRupees * ret.quantity * 100) / 100,
    length: dims.lengthCm,
    breadth: dims.breadthCm,
    height: dims.heightCm,
    weight: Math.max(0.01, dims.weightGrams / 1000),
  };

  // Persist intent first (unique channel id prevents a parallel duplicate).
  const snapshot = { id: origin.id, label: origin.label, city: origin.city, pincode: origin.pincode } as Prisma.InputJsonValue;
  let pickupId: string;
  try {
    if (existing) {
      // Compare-and-set: two concurrent clicks cannot both proceed to Shiprocket.
      const claimed = await db.returnPickup.updateMany({
        where: { id: existing.id, state: existing.state, channelOrderId: existing.channelOrderId },
        data: { channelOrderId, generation, state: "CREATING", providerOrderId: null, providerShipmentId: null, trackingNumber: null, courier: null, trackingUrl: null, lastProviderError: null, pickupAddressSnapshot: snapshot, createdById: input.actorId },
      });
      if (claimed.count !== 1) return { ok: false, message: "This reverse pickup is already being processed. Refresh." };
      pickupId = existing.id;
    } else {
      const row = await db.returnPickup.create({
        data: { returnRequestId: ret.id, channelOrderId, generation, state: "CREATING", pickupAddressSnapshot: snapshot, createdById: input.actorId },
      });
      pickupId = row.id;
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, message: "A reverse pickup is already being created for this return. Refresh." };
    }
    throw error;
  }

  const res = await shiprocketRaw("/orders/create/return", { method: "POST", body: JSON.stringify(payload) });
  const providerOrderId = pickString(res.data, "order_id");
  const message0 = providerErrorMessage(res.data, "");
  const duplicateId = /already exist|duplicate/i.test(message0);
  const definiteRejection = res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429 && !duplicateId;
  if (!providerOrderId) {
    const message = message0 || `Reverse pickup failed (HTTP ${res.status}).`;
    await db.returnPickup.update({
      where: { id: pickupId },
      data: res.uncertain || !definiteRejection
        ? { state: "UNCERTAIN", lastProviderError: "Unclear Shiprocket reply. Click again to reconcile before any retry." }
        : { state: "FAILED", lastProviderError: message },
    });
    return { ok: false, state: res.uncertain || !definiteRejection ? "UNCERTAIN" : "FAILED", message: res.uncertain || !definiteRejection ? "Shiprocket's reply was unclear. Click again to reconcile safely." : message };
  }

  const providerShipmentId = pickString(res.data, "shipment_id");
  await db.returnPickup.update({ where: { id: pickupId }, data: { providerOrderId, providerShipmentId, state: "CREATED" } });

  if (providerShipmentId) await assignReturnAwb(pickupId, providerShipmentId);

  await db.auditLog.create({
    data: { actorId: input.actorId, action: "RETURN_PICKUP_CREATED", entity: "ReturnRequest", entityId: ret.id, after: { channelOrderId, providerOrderId, providerShipmentId } },
  });
  await db.notification.createMany({
    data: [{
      audience: "USER", userId: ret.userId, channel: "EMAIL", type: "RETURN_PICKUP_SCHEDULED",
      title: "Your JEEVA return pickup is scheduled",
      body: `A courier will collect your return for order ${ret.orderItem.order.orderNumber}. Please keep the item packed with its tags.`,
      recipient: ret.orderItem.order.email, status: "PENDING", dedupeKey: `return-pickup-${ret.id}-${channelOrderId}`,
    }],
    skipDuplicates: true,
  });
  return { ok: true, state: "CREATED", message: "Reverse pickup booked with Shiprocket. The return moves to in-transit when the courier scans the pickup." };
}

/**
 * Pull tracking for a reverse pickup and advance the ReturnRequest only on
 * courier evidence: pickup scan → IN_TRANSIT, delivered to origin → RECEIVED.
 */
export async function syncReturnPickup(returnId: string, actorId: string | null): Promise<ReturnPickupResult> {
  const pickup = await db.returnPickup.findUnique({ where: { returnRequestId: returnId } });
  if (!pickup?.trackingNumber) return { ok: false, message: "No AWB for this reverse pickup yet." };
  const res = await shiprocketRaw(`/courier/track/awb/${encodeURIComponent(pickup.trackingNumber)}`, { method: "GET" });
  if (!res.ok) return { ok: false, message: res.uncertain ? "Shiprocket did not respond." : `Tracking failed (HTTP ${res.status}).` };

  const scans = pick(res.data, "tracking_data", "shipment_track_activities");
  const events: { label: string; at: Date }[] = [];
  if (Array.isArray(scans)) {
    for (const scan of scans) {
      const label = pickString(scan, "sr-status-label") ?? pickString(scan, "activity");
      const at = parseProviderDate(pickString(scan, "date"));
      if (label && at) events.push({ label, at });
    }
  }
  events.sort((a, b) => a.at.getTime() - b.at.getTime());

  let state = pickup.state;
  let lastAt = pickup.lastEventAt;
  let lastLabel = pickup.providerStatus;
  for (const event of events) {
    if (lastAt && event.at < lastAt) continue;
    const next = nextReturnPickupState(state, event.label);
    lastAt = event.at;
    lastLabel = event.label;
    if (next) state = next;
  }

  return db.$transaction(async (tx) => {
    await tx.returnPickup.update({ where: { id: pickup.id }, data: { state, providerStatus: lastLabel, lastEventAt: lastAt } });
    const ret = await tx.returnRequest.findUnique({ where: { id: returnId }, select: { status: true } });
    let returnStatus = ret?.status ?? null;
    if (ret && ["PICKED_UP", "IN_TRANSIT", "DELIVERED"].includes(state) && ret.status === "APPROVED") {
      await tx.returnRequest.updateMany({ where: { id: returnId, status: "APPROVED" }, data: { status: "IN_TRANSIT" } });
      returnStatus = "IN_TRANSIT";
    }
    if (state === "DELIVERED" && returnStatus === "IN_TRANSIT") {
      const changed = await tx.returnRequest.updateMany({ where: { id: returnId, status: "IN_TRANSIT" }, data: { status: "RECEIVED" } });
      if (changed.count === 1) {
        returnStatus = "RECEIVED";
        await tx.notification.createMany({
          data: [{ audience: "OWNER", channel: "IN_APP", type: "RETURN_RECEIVED", title: "Returned item delivered to origin", body: `Return ${returnId}: courier delivered the item back. Inspect it and decide restock/refund.`, dedupeKey: `return-received-${returnId}` }],
          skipDuplicates: true,
        });
      }
    }
    if (pickup.state !== state || returnStatus !== ret?.status) {
      await tx.auditLog.create({ data: { actorId, action: "RETURN_PICKUP_SYNCED", entity: "ReturnRequest", entityId: returnId, before: { pickupState: pickup.state, returnStatus: ret?.status ?? null }, after: { pickupState: state, returnStatus } } });
    }
    return { ok: true, state, message: `Reverse pickup: ${state.replaceAll("_", " ").toLowerCase()}${returnStatus ? `; return ${returnStatus.replaceAll("_", " ").toLowerCase()}` : ""}.` };
  });
}

/** Cancel a reverse pickup before the courier collects it. */
export async function cancelReturnPickup(returnId: string, actorId: string): Promise<ReturnPickupResult> {
  const pickup = await db.returnPickup.findUnique({ where: { returnRequestId: returnId } });
  if (!pickup?.providerOrderId) return { ok: false, message: "No reverse pickup booking to cancel." };
  if ((PICKUP_STATE_RANK[pickup.state] ?? 0) >= 3) return { ok: false, message: "The courier already collected the item." };
  const res = await shiprocketRaw("/orders/cancel", { method: "POST", body: JSON.stringify({ ids: [Number(pickup.providerOrderId)] }) });
  if (!res.ok) return { ok: false, message: res.uncertain ? "Shiprocket did not respond; check the panel before retrying." : providerErrorMessage(res.data, "Cancellation refused.") };
  const changed = await db.returnPickup.updateMany({ where: { id: pickup.id, state: { in: ["CREATED", "AWB_ASSIGNED"] } }, data: { state: "CANCELLED" } });
  await db.auditLog.create({ data: { actorId, action: "RETURN_PICKUP_CANCELLED", entity: "ReturnRequest", entityId: returnId, after: { providerOrderId: pickup.providerOrderId, applied: changed.count === 1 } } });
  return changed.count === 1
    ? { ok: true, state: "CANCELLED", message: "Reverse pickup cancelled." }
    : { ok: false, message: "The pickup progressed before cancellation completed. Sync to see the latest state." };
}
