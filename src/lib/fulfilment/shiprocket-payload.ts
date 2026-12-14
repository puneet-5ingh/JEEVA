/**
 * Pure builders for Shiprocket booking payloads. No I/O, unit-tested in
 * tests/shiprocket-payload.test.ts.
 *
 * Field names follow Shiprocket's documented "create adhoc order" contract
 * (POST /v1/external/orders/create/adhoc). They must be confirmed against a
 * real Shiprocket account before launch (see JEEVA-INTEGRATION-STATUS.md).
 */

export type ParcelLine = {
  title: string;
  sku: string;
  quantity: number;
  unitPricePaise: number;
  hsn?: string | null;
};

export type ParcelMoney = {
  /** Sum of this parcel's line totals (paise). */
  subtotalPaise: number;
  /** Order-level shipping + COD fee allocated to this parcel (paise). */
  chargesPaise: number;
  /** Order-level discount allocated to this parcel (paise). */
  discountPaise: number;
  /** Amount to collect (COD) or declared value (prepaid) for this parcel (paise). */
  totalPaise: number;
};

/**
 * Split order-level charges and discount across parcels so that the parcel
 * totals add up to the order grand total exactly (to the paisa). Charges go
 * to the first parcel; the discount is split in proportion to each parcel's
 * subtotal, with any rounding remainder on the last parcel.
 */
export function allocateParcelMoney(input: {
  parcelSubtotalsPaise: number[];
  orderChargesPaise: number;
  orderDiscountPaise: number;
}): ParcelMoney[] {
  const subtotals = input.parcelSubtotalsPaise;
  if (subtotals.length === 0) return [];
  for (const value of [...subtotals, input.orderChargesPaise, input.orderDiscountPaise]) {
    if (!Number.isSafeInteger(value) || value < 0) throw new Error("INVALID_PARCEL_AMOUNT");
  }
  const totalSubtotal = subtotals.reduce((sum, value) => sum + value, 0);
  if (input.orderDiscountPaise > totalSubtotal + input.orderChargesPaise) {
    throw new Error("DISCOUNT_EXCEEDS_ORDER");
  }

  let discountLeft = input.orderDiscountPaise;
  const result = subtotals.map((subtotalPaise, index) => {
    const chargesPaise = index === 0 ? input.orderChargesPaise : 0;
    const proportional = totalSubtotal === 0
      ? 0
      : Math.floor((input.orderDiscountPaise * subtotalPaise) / totalSubtotal);
    const discountPaise = Math.min(proportional, discountLeft, subtotalPaise + chargesPaise);
    discountLeft -= discountPaise;
    return { subtotalPaise, chargesPaise, discountPaise, totalPaise: subtotalPaise + chargesPaise - discountPaise };
  });
  // Distribute any remaining discount (rounding / clamping) across parcels with headroom.
  for (const parcel of result) {
    if (discountLeft <= 0) break;
    const room = parcel.totalPaise;
    const take = Math.min(room, discountLeft);
    parcel.discountPaise += take;
    parcel.totalPaise -= take;
    discountLeft -= take;
  }
  if (discountLeft !== 0) throw new Error("DISCOUNT_ALLOCATION_FAILED");
  return result;
}

export type ParcelDimensions = {
  weightGrams: number;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
};

export function validateDimensions(value: ParcelDimensions): string | null {
  if (!Number.isInteger(value.weightGrams) || value.weightGrams < 1 || value.weightGrams > 100000) {
    return "Parcel weight must be between 1 g and 100 kg.";
  }
  for (const [name, cm] of [["length", value.lengthCm], ["breadth", value.breadthCm], ["height", value.heightCm]] as const) {
    if (!Number.isInteger(cm) || cm < 1 || cm > 300) return `Parcel ${name} must be between 1 and 300 cm.`;
  }
  return null;
}

/** Parse "LxBxH" (cm) from configuration, e.g. "30x25x5". */
export function parseDefaultDimensions(raw: string | undefined): { lengthCm: number; breadthCm: number; heightCm: number } | null {
  const match = raw?.trim().match(/^(\d{1,3})\s*x\s*(\d{1,3})\s*x\s*(\d{1,3})$/i);
  if (!match) return null;
  return { lengthCm: Number(match[1]), breadthCm: Number(match[2]), heightCm: Number(match[3]) };
}

/** Deterministic, provider-safe merchant order id for one parcel booking generation. */
export function buildChannelOrderId(orderNumber: string, shipmentId: string, generation: number): string {
  const safe = `${orderNumber}-${shipmentId.slice(-6)}-${generation}`.replace(/[^A-Za-z0-9-]/g, "");
  return safe.slice(0, 50);
}

function rupees(paise: number): number {
  return Math.round(paise) / 100;
}

function splitName(fullName: string): { first: string; last: string } {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return { first: parts[0] || "Customer", last: "" };
  return { first: parts.slice(0, -1).join(" "), last: parts[parts.length - 1] ?? "" };
}

function istTimestamp(date: Date): string {
  // Shiprocket expects "YYYY-MM-DD HH:mm" (IST).
  const ist = new Date(date.getTime() + 330 * 60000);
  return ist.toISOString().slice(0, 16).replace("T", " ");
}

export type BuildAdhocOrderInput = {
  channelOrderId: string;
  placedAt: Date;
  pickupLocation: string;
  customer: {
    fullName: string;
    email: string;
    phone: string;
    line1: string;
    line2?: string | null;
    landmark?: string | null;
    city: string;
    state: string;
    pincode: string;
  };
  lines: ParcelLine[];
  money: ParcelMoney;
  paymentMethod: "COD" | "Prepaid";
  dimensions: ParcelDimensions;
};

export function buildAdhocOrderPayload(input: BuildAdhocOrderInput): Record<string, unknown> {
  if (!input.pickupLocation.trim()) throw new Error("PICKUP_LOCATION_MISSING");
  if (input.lines.length === 0) throw new Error("PARCEL_HAS_NO_ITEMS");
  const dimensionError = validateDimensions(input.dimensions);
  if (dimensionError) throw new Error(dimensionError);
  if (!/^[1-9]\d{5}$/.test(input.customer.pincode)) throw new Error("INVALID_DELIVERY_PINCODE");
  const phone = input.customer.phone.replace(/\D/g, "").slice(-10);
  if (!/^[6-9]\d{9}$/.test(phone)) throw new Error("INVALID_CUSTOMER_PHONE");

  const { first, last } = splitName(input.customer.fullName);
  const address2 = [input.customer.line2, input.customer.landmark].filter(Boolean).join(", ");

  return {
    order_id: input.channelOrderId,
    order_date: istTimestamp(input.placedAt),
    pickup_location: input.pickupLocation.trim(),
    billing_customer_name: first,
    billing_last_name: last,
    billing_address: input.customer.line1,
    billing_address_2: address2,
    billing_city: input.customer.city,
    billing_pincode: input.customer.pincode,
    billing_state: input.customer.state,
    billing_country: "India",
    billing_email: input.customer.email,
    billing_phone: phone,
    shipping_is_billing: true,
    order_items: input.lines.map((line) => ({
      name: line.title.slice(0, 200),
      sku: line.sku,
      units: line.quantity,
      selling_price: rupees(line.unitPricePaise),
      discount: 0,
      tax: 0,
      ...(line.hsn ? { hsn: line.hsn } : {}),
    })),
    payment_method: input.paymentMethod,
    shipping_charges: rupees(input.money.chargesPaise),
    giftwrap_charges: 0,
    transaction_charges: 0,
    total_discount: rupees(input.money.discountPaise),
    sub_total: rupees(input.money.subtotalPaise),
    length: input.dimensions.lengthCm,
    breadth: input.dimensions.breadthCm,
    height: input.dimensions.heightCm,
    weight: Math.max(0.01, Math.round(input.dimensions.weightGrams) / 1000),
  };
}

/** Safely read nested provider fields. */
export function pick(value: unknown, ...path: (string | number)[]): unknown {
  let current: unknown = value;
  for (const key of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<string | number, unknown>)[key];
  }
  return current;
}

export function pickString(value: unknown, ...path: (string | number)[]): string | null {
  const found = pick(value, ...path);
  if (typeof found === "string" && found.trim()) return found.trim();
  if (typeof found === "number" && Number.isFinite(found)) return String(found);
  return null;
}

/** Shiprocket error bodies use "message" and sometimes an "errors" map. */
export function providerErrorMessage(data: unknown, fallback: string): string {
  const message = pickString(data, "message");
  const errors = pick(data, "errors");
  let detail = "";
  if (errors && typeof errors === "object") {
    detail = Object.values(errors as Record<string, unknown>)
      .flat()
      .filter((value) => typeof value === "string")
      .join(" ");
  }
  return [message, detail].filter(Boolean).join(" — ").slice(0, 500) || fallback;
}
