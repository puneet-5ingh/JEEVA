import { describe, expect, it } from "vitest";
import { mapCourierStatus, nextParcelStatus, trackingEventKey } from "../src/lib/fulfilment/tracking-status";
import { aggregateOrderStatus, deriveOrderStatus } from "../src/lib/shipment-workflow";

const status = (label: string) => {
  const mapped = mapCourierStatus(label);
  return mapped.kind === "status" ? mapped.status : mapped.kind;
};

describe("courier status mapping", () => {
  it("maps forward-path labels", () => {
    expect(status("PICKED UP")).toBe("PICKED_UP");
    expect(status("IN TRANSIT")).toBe("IN_TRANSIT");
    expect(status("Reached at Destination Hub")).toBe("IN_TRANSIT");
    expect(status("OUT FOR DELIVERY")).toBe("OUT_FOR_DELIVERY");
    expect(status("DELIVERED")).toBe("DELIVERED");
  });
  it("maps exceptions and RTO before generic matches", () => {
    expect(status("UNDELIVERED")).toBe("NDR");
    expect(status("RTO INITIATED")).toBe("RTO_INITIATED");
    expect(status("RTO IN TRANSIT")).toBe("RTO_IN_TRANSIT");
    expect(status("RTO DELIVERED")).toBe("RTO_DELIVERED");
    expect(status("CANCELED")).toBe("CANCELLED");
    expect(status("LOST")).toBe("LOST");
    expect(status("DAMAGED IN TRANSIT")).toBe("DAMAGED");
  });
  it("treats pre-pickup steps as informational, never as picked up", () => {
    expect(status("OUT FOR PICKUP")).toBe("informational");
    expect(status("PICKUP SCHEDULED")).toBe("informational");
    expect(status("AWB ASSIGNED")).toBe("informational");
  });
  it("does not treat a cancellation request as cancelled", () => {
    expect(status("CANCELLATION REQUESTED")).toBe("informational");
    expect(status("Canceled")).toBe("CANCELLED");
  });
  it("never guesses unknown statuses", () => {
    expect(status("SOMETHING NEW")).toBe("unknown");
    expect(status("")).toBe("unknown");
  });
});

describe("parcel status transitions", () => {
  it("advances forward and ignores regressions and duplicates", () => {
    expect(nextParcelStatus("PICKED_UP", "IN_TRANSIT")).toBe("IN_TRANSIT");
    expect(nextParcelStatus("OUT_FOR_DELIVERY", "IN_TRANSIT")).toBeNull();
    expect(nextParcelStatus("IN_TRANSIT", "IN_TRANSIT")).toBeNull();
    expect(nextParcelStatus("CREATED", "DELIVERED")).toBe("DELIVERED");
  });
  it("never changes a terminal parcel", () => {
    for (const terminal of ["DELIVERED", "RTO_DELIVERED", "RETURNED_TO_SENDER", "CANCELLED", "FAILED", "LOST", "DAMAGED"]) {
      expect(nextParcelStatus(terminal, "IN_TRANSIT")).toBeNull();
      expect(nextParcelStatus(terminal, "DELIVERED")).toBeNull();
    }
  });
  it("supports NDR re-attempt cycles", () => {
    expect(nextParcelStatus("OUT_FOR_DELIVERY", "NDR")).toBe("NDR");
    expect(nextParcelStatus("NDR", "OUT_FOR_DELIVERY")).toBe("OUT_FOR_DELIVERY");
    expect(nextParcelStatus("NDR", "DELIVERED")).toBe("DELIVERED");
    expect(nextParcelStatus("CREATED", "NDR")).toBeNull();
  });
  it("keeps RTO one-way and ordered", () => {
    expect(nextParcelStatus("NDR", "RTO_INITIATED")).toBe("RTO_INITIATED");
    expect(nextParcelStatus("RTO_INITIATED", "RTO_IN_TRANSIT")).toBe("RTO_IN_TRANSIT");
    expect(nextParcelStatus("RTO_IN_TRANSIT", "RTO_INITIATED")).toBeNull();
    expect(nextParcelStatus("RTO_IN_TRANSIT", "DELIVERED")).toBeNull();
    expect(nextParcelStatus("RTO_IN_TRANSIT", "RTO_DELIVERED")).toBe("RTO_DELIVERED");
    expect(nextParcelStatus("CREATED", "RTO_INITIATED")).toBeNull();
  });
  it("never fails a parcel the courier has not picked up", () => {
    expect(nextParcelStatus("CREATED", "LOST")).toBeNull();
    expect(nextParcelStatus("IN_TRANSIT", "LOST")).toBe("LOST");
    expect(nextParcelStatus("IN_TRANSIT", "DAMAGED")).toBe("DAMAGED");
  });
  it("only cancels parcels the courier does not have", () => {
    expect(nextParcelStatus("CREATED", "CANCELLED")).toBe("CANCELLED");
    expect(nextParcelStatus("IN_TRANSIT", "CANCELLED")).toBeNull();
  });
});

describe("order status derivation", () => {
  it("moves a packed order to shipped once any parcel is picked up", () => {
    expect(deriveOrderStatus("PACKING", ["PICKED_UP", "CREATED"])).toBe("SHIPPED");
    expect(deriveOrderStatus("PACKING", ["CREATED", "CANCELLED"])).toBeNull();
  });
  it("delivers only when every active parcel is delivered (cancelled parcels ignored)", () => {
    expect(deriveOrderStatus("SHIPPED", ["DELIVERED", "CANCELLED"])).toBe("DELIVERED");
    expect(deriveOrderStatus("PACKING", ["DELIVERED"])).toBe("DELIVERED");
    expect(aggregateOrderStatus("SHIPPED", ["DELIVERED", "NDR"])).toBeNull();
  });
  it("marks returned when all parcels are back at origin", () => {
    expect(aggregateOrderStatus("SHIPPED", ["RTO_DELIVERED", "RETURNED_TO_SENDER"])).toBe("RETURNED");
    expect(aggregateOrderStatus("SHIPPED", ["RTO_DELIVERED", "DELIVERED"])).toBeNull();
  });
  it("does not resurrect closed orders", () => {
    expect(deriveOrderStatus("CANCELLED", ["DELIVERED"])).toBeNull();
    expect(deriveOrderStatus("REFUNDED", ["PICKED_UP"])).toBeNull();
  });
});

describe("tracking event keys", () => {
  it("are identical for the same scan from webhook and sync", () => {
    const at = new Date("2026-12-13T04:30:00Z");
    expect(trackingEventKey("OUT FOR DELIVERY", at)).toBe(trackingEventKey("out_for_delivery", at));
    expect(trackingEventKey("OUT FOR DELIVERY", at)).not.toBe(trackingEventKey("OUT FOR DELIVERY", new Date(at.getTime() + 60000)));
  });
  it("keeps a failed-before-pickup order out of SHIPPED", () => {
    expect(deriveOrderStatus("PACKING", ["FAILED"])).toBeNull();
  });
});
