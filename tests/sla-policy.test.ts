import { describe, expect, it } from "vitest";
import { evaluateSla, rulesFor, slaDedupeKey, SLA_RULES } from "@/lib/sla/policy";

const hours = (h: number) => new Date(Date.UTC(2026, 11, 19, 12) - h * 3_600_000);
const now = new Date(Date.UTC(2026, 11, 19, 12));
const confirm = SLA_RULES.find((r) => r.id === "ORDER_CONFIRM")!;

describe("SLA policy", () => {
  it("is not a breach exactly at the limit", () => {
    expect(evaluateSla(confirm, { status: "ORDER_PLACED", enteredAt: hours(24), now })).toBeNull();
  });
  it("breaches once the limit is exceeded", () => {
    expect(evaluateSla(confirm, { status: "ORDER_PLACED", enteredAt: hours(26), now })).toEqual({ hoursOver: 2 });
  });
  it("ignores statuses the rule does not cover", () => {
    expect(evaluateSla(confirm, { status: "CONFIRMED", enteredAt: hours(100), now })).toBeNull();
  });
  it("maps a status to the rules that cover it", () => {
    expect(rulesFor("ORDER", "EXCEPTION").map((r) => r.id)).toEqual(["ORDER_EXCEPTION"]);
    expect(rulesFor("RETURN", "RECEIVED").map((r) => r.id)).toEqual(["RETURN_INSPECTION"]);
    expect(rulesFor("ORDER", "DELIVERED")).toEqual([]);
  });
  it("gives a new dedupe key for each new time in status", () => {
    expect(slaDedupeKey(confirm, "o1", hours(30))).not.toBe(slaDedupeKey(confirm, "o1", hours(40)));
    expect(slaDedupeKey(confirm, "o1", hours(30))).toBe(slaDedupeKey(confirm, "o1", hours(30)));
  });
  it("keeps every limit at or above the cron's 24-hour pre-filter", () => {
    for (const rule of SLA_RULES) expect(rule.limitHours).toBeGreaterThanOrEqual(24);
  });
  it("asks sellers to accept a new order within 24 hours", () => {
    const accept = SLA_RULES.find((r) => r.id === "SELLER_ACCEPT")!;
    expect(rulesFor("SELLER", "NEW").map((r) => r.id)).toEqual(["SELLER_ACCEPT"]);
    expect(evaluateSla(accept, { status: "NEW", enteredAt: hours(23), now })).toBeNull();
    expect(evaluateSla(accept, { status: "NEW", enteredAt: hours(30), now })).toEqual({ hoursOver: 6 });
  });
  it("asks sellers to make an accepted order ready within 48 hours", () => {
    expect(rulesFor("SELLER", "ACCEPTED").map((r) => r.id)).toEqual(["SELLER_DISPATCH"]);
    expect(rulesFor("SELLER", "PACKED").map((r) => r.id)).toEqual(["SELLER_DISPATCH"]);
    expect(rulesFor("SELLER", "READY_TO_SHIP")).toEqual([]);
  });
});
