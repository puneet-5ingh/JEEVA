import { afterEach, describe, expect, it } from "vitest";
import { isRazorpayEnabled } from "@/lib/payment-flags";
import { isSameOriginRequest, secretsMatch } from "@/lib/request-origin";

const saved = { ...process.env };
afterEach(() => {
  process.env = { ...saved };
});

describe("Razorpay launch gate", () => {
  it("stays disabled when keys exist but the owner has not enabled it", () => {
    process.env.RAZORPAY_KEY_ID = "rzp_test_x";
    process.env.RAZORPAY_KEY_SECRET = "secret";
    delete process.env.RAZORPAY_ENABLED;
    expect(isRazorpayEnabled()).toBe(false);
  });
  it("stays disabled when enabled but keys are missing", () => {
    process.env.RAZORPAY_ENABLED = "true";
    delete process.env.RAZORPAY_KEY_ID;
    process.env.RAZORPAY_KEY_SECRET = "secret";
    expect(isRazorpayEnabled()).toBe(false);
  });
  it("enables only with explicit flag and both keys", () => {
    process.env.RAZORPAY_ENABLED = "true";
    process.env.RAZORPAY_KEY_ID = "rzp_test_x";
    process.env.RAZORPAY_KEY_SECRET = "secret";
    expect(isRazorpayEnabled()).toBe(true);
  });
});

describe("request origin guard", () => {
  it("accepts same origin and rejects others", () => {
    process.env.APP_URL = "https://jeeva.example";
    const ok = new Request("https://jeeva.example/api/x", { method: "POST", headers: { origin: "https://jeeva.example" } });
    const bad = new Request("https://jeeva.example/api/x", { method: "POST", headers: { origin: "https://evil.example" } });
    const none = new Request("https://jeeva.example/api/x", { method: "POST" });
    expect(isSameOriginRequest(ok)).toBe(true);
    expect(isSameOriginRequest(bad)).toBe(false);
    expect(isSameOriginRequest(none)).toBe(false);
  });
});

describe("secretsMatch", () => {
  it("compares secrets safely", () => {
    expect(secretsMatch("abc", "abc")).toBe(true);
    expect(secretsMatch("abc", "abd")).toBe(false);
    expect(secretsMatch("abc", "abcd")).toBe(false);
    expect(secretsMatch(null, "abc")).toBe(false);
    expect(secretsMatch("abc", "")).toBe(false);
  });
});
