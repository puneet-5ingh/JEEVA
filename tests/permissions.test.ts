import { describe, expect, it } from "vitest";
import { ALL_PERMISSIONS, hasPermission, isPermission, STAFF_PAGES } from "../src/lib/permissions";

describe("staff permissions", () => {
  it("gives the owner every permission", () => {
    for (const p of ALL_PERMISSIONS) expect(hasPermission("SUPER_ADMIN", [], p)).toBe(true);
  });
  it("gives staff only what their role lists", () => {
    expect(hasPermission("ADMIN", ["orders:read"], "orders:read")).toBe(true);
    expect(hasPermission("ADMIN", ["orders:read"], "orders:update")).toBe(false);
    expect(hasPermission("ADMIN", [], "shipping:manage")).toBe(false);
  });
  it("never grants anything to customers or unknown roles", () => {
    expect(hasPermission("CUSTOMER", ["orders:read"], "orders:read")).toBe(false);
    expect(hasPermission("", ["orders:read"], "orders:read")).toBe(false);
  });
  it("has no finance, supplier, staff or settings permission in the catalogue", () => {
    for (const p of ALL_PERMISSIONS) expect(/finance|payout|supplier|seller|staff|setting|integration|security|product:write|products:write/.test(p)).toBe(false);
  });
  it("only opens fulfilment pages (plus read-only payment monitoring) to staff", () => {
    for (const page of STAFF_PAGES) expect(/^\/admin\/(orders|shipping|returns|inventory|warehouse|support|payments|settings\/payment-gateway)$/.test(page.prefix)).toBe(true);
    // Payment pages are only ever gated by the read-only permission.
    for (const page of STAFF_PAGES.filter((p) => p.prefix.includes("payment"))) expect(page.permission).toBe("payments:read");
  });
  it("rejects unknown permission strings", () => {
    expect(isPermission("orders:read")).toBe(true);
    expect(isPermission("finance:manage")).toBe(false);
    expect(isPermission("__proto__")).toBe(false);
  });
});
