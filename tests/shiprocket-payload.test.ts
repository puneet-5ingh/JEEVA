import { describe, expect, it } from "vitest";
import {
  allocateParcelMoney,
  buildAdhocOrderPayload,
  buildChannelOrderId,
  parseDefaultDimensions,
  providerErrorMessage,
} from "../src/lib/fulfilment/shiprocket-payload";
import { extractActivities, parseProviderDate } from "../src/lib/fulfilment/tracking-sync";

describe("parcel money allocation", () => {
  it("sums exactly to the order total across parcels", () => {
    const parcels = allocateParcelMoney({ parcelSubtotalsPaise: [100000, 33333, 66667], orderChargesPaise: 9900, orderDiscountPaise: 10001 });
    const total = parcels.reduce((sum, p) => sum + p.totalPaise, 0);
    expect(total).toBe(100000 + 33333 + 66667 + 9900 - 10001);
    expect(parcels[0]!.chargesPaise).toBe(9900);
    expect(parcels.every((p) => p.totalPaise >= 0)).toBe(true);
  });
  it("never drops discount when a parcel is clamped", () => {
    const parcels = allocateParcelMoney({ parcelSubtotalsPaise: [1000, 100000], orderChargesPaise: 0, orderDiscountPaise: 50000 });
    expect(parcels.reduce((sum, p) => sum + p.totalPaise, 0)).toBe(101000 - 50000);
    expect(parcels.every((p) => p.totalPaise >= 0)).toBe(true);
    const clamped = allocateParcelMoney({ parcelSubtotalsPaise: [100, 100, 100], orderChargesPaise: 0, orderDiscountPaise: 299 });
    expect(clamped.reduce((sum, p) => sum + p.totalPaise, 0)).toBe(1);
  });
  it("handles a single parcel", () => {
    expect(allocateParcelMoney({ parcelSubtotalsPaise: [299900], orderChargesPaise: 0, orderDiscountPaise: 0 })[0]!.totalPaise).toBe(299900);
  });
  it("rejects invalid amounts", () => {
    expect(() => allocateParcelMoney({ parcelSubtotalsPaise: [-1], orderChargesPaise: 0, orderDiscountPaise: 0 })).toThrow();
    expect(() => allocateParcelMoney({ parcelSubtotalsPaise: [100], orderChargesPaise: 0, orderDiscountPaise: 500 })).toThrow();
  });
});

describe("adhoc order payload", () => {
  const base = {
    channelOrderId: "JV-1-abcdef-1",
    placedAt: new Date("2026-12-12T06:30:00Z"),
    pickupLocation: "Primary",
    customer: { fullName: "Asha Rao Kumar", email: "a@example.com", phone: "+91 98765 43210", line1: "12 MG Road", line2: "Flat 3", landmark: "Near park", city: "Bengaluru", state: "Karnataka", pincode: "560001" },
    lines: [{ title: "Silk shirt", sku: "SKU-1", quantity: 2, unitPricePaise: 149950 }],
    money: { subtotalPaise: 299900, chargesPaise: 0, discountPaise: 0, totalPaise: 299900 },
    paymentMethod: "COD" as const,
    dimensions: { weightGrams: 800, lengthCm: 30, breadthCm: 25, heightCm: 5 },
  };
  it("builds the documented fields with rupee amounts and IST date", () => {
    const payload = buildAdhocOrderPayload(base);
    expect(payload.order_id).toBe("JV-1-abcdef-1");
    expect(payload.order_date).toBe("2026-12-12 12:00");
    expect(payload.billing_customer_name).toBe("Asha Rao");
    expect(payload.billing_last_name).toBe("Kumar");
    expect(payload.billing_phone).toBe("9876543210");
    expect(payload.sub_total).toBe(2999);
    expect(payload.weight).toBe(0.8);
    expect(payload.payment_method).toBe("COD");
    expect((payload.order_items as { selling_price: number }[])[0]!.selling_price).toBe(1499.5);
  });
  it("refuses incomplete bookings", () => {
    expect(() => buildAdhocOrderPayload({ ...base, pickupLocation: " " })).toThrow("PICKUP_LOCATION_MISSING");
    expect(() => buildAdhocOrderPayload({ ...base, lines: [] })).toThrow();
    expect(() => buildAdhocOrderPayload({ ...base, customer: { ...base.customer, phone: "12345" } })).toThrow();
    expect(() => buildAdhocOrderPayload({ ...base, dimensions: { ...base.dimensions, weightGrams: 0 } })).toThrow();
  });
});

describe("helpers", () => {
  it("builds deterministic, safe channel order ids", () => {
    expect(buildChannelOrderId("JV-123-ABC", "ckshipment99xyz", 2)).toBe("JV-123-ABC-t99xyz-2");
    expect(buildChannelOrderId("JV/1", "abcdefgh", 1)).toBe("JV1-cdefgh-1");
  });
  it("parses default dimensions", () => {
    expect(parseDefaultDimensions("30x25x5")).toEqual({ lengthCm: 30, breadthCm: 25, heightCm: 5 });
    expect(parseDefaultDimensions("bad")).toBeNull();
  });
  it("reads provider error messages", () => {
    expect(providerErrorMessage({ message: "Invalid data", errors: { pickup_location: ["Wrong pickup location"] } }, "x")).toBe("Invalid data — Wrong pickup location");
    expect(providerErrorMessage({}, "fallback")).toBe("fallback");
  });
  it("parses IST provider timestamps", () => {
    expect(parseProviderDate("2026-12-12 12:00:00")?.toISOString()).toBe("2026-12-12T06:30:00.000Z");
    expect(parseProviderDate("13 12 2026 09:15:00")?.toISOString()).toBe("2026-12-13T03:45:00.000Z");
    expect(parseProviderDate("13-12-2026 09:15:00")?.toISOString()).toBe("2026-12-13T03:45:00.000Z");
    expect(parseProviderDate("nonsense")).toBeNull();
  });
  it("extracts scan activities oldest first", () => {
    const data = { tracking_data: { shipment_track_activities: [
      { date: "2026-12-13 10:00:00", "sr-status-label": "IN TRANSIT", location: "Mumbai" },
      { date: "2026-12-12 18:00:00", "sr-status-label": "PICKED UP", location: "Surat" },
    ] } };
    const acts = extractActivities(data, "AWB1");
    expect(acts.map((a) => a.label)).toEqual(["PICKED UP", "IN TRANSIT"]);
    expect(new Set(acts.map((a) => a.key)).size).toBe(2);
  });
});
