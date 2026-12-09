import { describe, expect, it } from "vitest";
import { aggregateOrderStatus } from "../src/lib/shipment-workflow";

describe("multi-parcel order status aggregation", () => {
  it("delivers the customer order only after every parcel is delivered", () => {
    expect(aggregateOrderStatus("SHIPPED", ["DELIVERED", "OUT_FOR_DELIVERY"])).toBe("OUT_FOR_DELIVERY");
    expect(aggregateOrderStatus("OUT_FOR_DELIVERY", ["DELIVERED", "DELIVERED"])).toBe("DELIVERED");
  });

  it("moves to last-mile only when every parcel is at last-mile or delivered", () => {
    expect(aggregateOrderStatus("SHIPPED", ["OUT_FOR_DELIVERY", "DELIVERED"])).toBe("OUT_FOR_DELIVERY");
    expect(aggregateOrderStatus("SHIPPED", ["OUT_FOR_DELIVERY", "IN_TRANSIT"])).toBeNull();
  });

  it("marks the order returned only when every parcel is returned to sender", () => {
    expect(aggregateOrderStatus("SHIPPED", ["RETURNED_TO_SENDER", "IN_TRANSIT"])).toBeNull();
    expect(aggregateOrderStatus("OUT_FOR_DELIVERY", ["RETURNED_TO_SENDER", "RETURNED_TO_SENDER"])).toBe("RETURNED");
  });

  it("does not resurrect cancelled, returned, refunded, or return-requested orders", () => {
    for (const status of ["CANCELLED", "RETURNED", "REFUNDED", "RETURN_REQUESTED", "DELIVERED"]) {
      expect(aggregateOrderStatus(status, ["DELIVERED"])).toBeNull();
    }
  });

  it("does not infer a result for empty parcel lists", () => {
    expect(aggregateOrderStatus("SHIPPED", [])).toBeNull();
  });
});
