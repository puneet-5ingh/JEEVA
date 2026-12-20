import { describe, expect, it } from "vitest";
import { MAX_NOTIFICATION_ATTEMPTS, failureUpdate, readyChannels, retryDelayMinutes } from "@/lib/notifications/delivery-policy";

describe("notification outbox policy", () => {
  it("lists only channels whose credentials are set", () => {
    expect(readyChannels({})).toEqual([]);
    expect(readyChannels({ RESEND_API_KEY: "re_x", EMAIL_FROM: "a@b.in" })).toEqual(["EMAIL"]);
    expect(readyChannels({ RESEND_API_KEY: "re_x" })).toEqual([]);
    expect(readyChannels({ WHATSAPP_TOKEN: "t", WHATSAPP_PHONE_NUMBER_ID: "1" })).toEqual(["WHATSAPP"]);
  });
  it("backs off exponentially and caps at one hour", () => {
    expect(retryDelayMinutes(1)).toBe(2);
    expect(retryDelayMinutes(3)).toBe(8);
    expect(retryDelayMinutes(10)).toBe(60);
  });
  it("schedules a retry after a failure before the limit", () => {
    const now = new Date("2026-12-19T10:00:00Z");
    const u = failureUpdate(2, "EMAIL_SEND_FAILED_500", now);
    expect(u.status).toBe("FAILED");
    expect(u.nextAttemptAt?.toISOString()).toBe("2026-12-19T10:04:00.000Z");
  });
  it("dead-letters a row once attempts are exhausted", () => {
    const u = failureUpdate(MAX_NOTIFICATION_ATTEMPTS, "x".repeat(900), new Date());
    expect(u.nextAttemptAt).toBeNull();
    expect(u.lastError.length).toBe(500);
  });
});
