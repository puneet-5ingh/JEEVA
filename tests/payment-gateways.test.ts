import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { resolveFromSelection, razorpayReadiness } from "../src/lib/payments/gateway-service";
import { performGatewaySwitch, switchSchema, type GatewaySwitchClient } from "../src/lib/payments/gateway-policy";
import { onlineCheckoutSchema } from "../src/lib/payments/online-checkout";
import { createPaymentStatusToken, verifyPaymentStatusToken } from "../src/lib/payments/status-token";
import { hasPermission } from "../src/lib/permissions";
import { rateLimit, resetRateLimitsForTests } from "../src/lib/rate-limit";

const saved = { ...process.env };

function razorpayOn() {
  process.env.RAZORPAY_ENABLED = "true";
  process.env.RAZORPAY_KEY_ID = "rzp_test_abc";
  process.env.RAZORPAY_KEY_SECRET = "rzp_secret";
}

beforeEach(() => {
  for (const k of Object.keys(process.env)) if (k.startsWith("RAZORPAY_")) delete process.env[k];
  process.env.APP_URL = "http://localhost:3000";
  resetRateLimitsForTests();
});
afterEach(() => {
  process.env = { ...saved };
  vi.unstubAllGlobals();
});

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

describe("1. the online gateway is Razorpay", () => {
  it("Razorpay selected and ready -> resolver returns Razorpay", () => {
    razorpayOn();
    const r = resolveFromSelection("RAZORPAY");
    expect(r.ok && r.id).toBe("RAZORPAY");
  });
  it("no removed-provider code is left under src/", () => {
    const offenders = listFiles("src")
      .filter((file) => /\.(ts|tsx)$/.test(file))
      .filter((file) => /youpi/i.test(readFileSync(file, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("2. only one online gateway can be active", () => {
  it("the switch payload carries a single nullable gateway, never a list", () => {
    expect(switchSchema.safeParse({ activeGateway: "RAZORPAY", confirm: true }).success).toBe(true);
    expect(switchSchema.safeParse({ activeGateway: null, confirm: true }).success).toBe(true);
    expect(switchSchema.safeParse({ activeGateway: ["RAZORPAY"], confirm: true }).success).toBe(false);
    expect(switchSchema.safeParse({ activeGateway: "RAZORPAY", alsoEnable: "PAYPAL", confirm: true }).success).toBe(false);
    expect(switchSchema.safeParse({ activeGateway: "PAYPAL", confirm: true }).success).toBe(false);
    expect(switchSchema.safeParse({ activeGateway: "RAZORPAY" }).success).toBe(false);
  });
});

describe("3. COD is independent of the online gateway", () => {
  it("online-off does not touch COD (COD route has its own schema and never calls the resolver)", async () => {
    const off = resolveFromSelection(null);
    expect(off.ok).toBe(false);
    const cod = readFileSync("src/app/api/checkout/place-order/route.ts", "utf8");
    expect(cod.includes("resolveActiveGateway")).toBe(false);
    expect(cod.includes('paymentMethod: z.literal("COD")')).toBe(true);
  });
});

describe("4. customer cannot override the selected gateway", () => {
  it("the online checkout schema strips any gateway/provider field", () => {
    const parsed = onlineCheckoutSchema.parse({
      fullName: "Asha K", email: "a@b.in", phone: "9876543210", line1: "1 MG Road", city: "Pune", state: "MH",
      pincode: "411001", shippingMethodId: "std", idempotencyKey: "abcdefgh12", gateway: "RAZORPAY", provider: "RAZORPAY",
    });
    expect("gateway" in parsed).toBe(false);
    expect("provider" in parsed).toBe(false);
  });
  it("online checkout code never reads a provider from the request", async () => {
    const src = readFileSync("src/lib/payments/online-checkout.ts", "utf8");
    expect(/input\.(gateway|provider)/.test(src)).toBe(false);
    expect(src.includes("resolveActiveGateway()")).toBe(true);
    const legacy = readFileSync("src/app/api/checkout/razorpay/create-order/route.ts", "utf8");
    expect(legacy.includes("createOnlineCheckout")).toBe(true);
    expect(legacy.includes("createRazorpayOrder")).toBe(false);
  });
});

describe("5. inactive or unready gateway cannot create new sessions", () => {
  it("online off -> refused", () => {
    razorpayOn();
    const r = resolveFromSelection(null);
    expect(!r.ok && r.reason).toBe("ONLINE_DISABLED");
  });
  it("Razorpay selected but RAZORPAY_ENABLED not true -> refused", () => {
    razorpayOn();
    process.env.RAZORPAY_ENABLED = "false";
    const r = resolveFromSelection("RAZORPAY");
    expect(!r.ok && r.reason).toBe("GATEWAY_NOT_READY");
  });
});

describe("6. unauthorized staff cannot switch gateways; switching is audited", () => {
  function fakeClient(initial: string | null) {
    const state = { row: initial === null ? null : ({ activeGateway: initial } as { activeGateway: string | null } | null), audits: [] as Array<Record<string, unknown>> };
    const tx = {
      paymentGatewaySetting: {
        findUnique: async () => state.row,
        upsert: async (args: { update: { activeGateway: string | null } }) => { state.row = { activeGateway: args.update.activeGateway }; return state.row; },
      },
      auditLog: { create: async (args: { data: Record<string, unknown> }) => { state.audits.push(args.data); return args.data; } },
    };
    const client: GatewaySwitchClient = { $transaction: async (fn) => fn(tx as never) };
    return { state, client };
  }
  const readyAll = () => ({ ready: true, configured: true, label: "Razorpay", missing: [] });

  it("staff with payments:read can view but the switch refuses them", async () => {
    expect(hasPermission("ADMIN", ["payments:read"], "payments:read")).toBe(true);
    const { state, client } = fakeClient("RAZORPAY");
    const res = await performGatewaySwitch({ actor: { id: "staff1", role: "ADMIN", isOwner: false }, body: { activeGateway: null, confirm: true }, ip: null, readiness: readyAll, legacyDefault: null, client });
    expect(!res.ok && res.status).toBe(403);
    expect(state.row?.activeGateway).toBe("RAZORPAY");
    expect(state.audits.length).toBe(0);
  });
  it("signed-out caller is refused", async () => {
    const { client } = fakeClient(null);
    const res = await performGatewaySwitch({ actor: null, body: { activeGateway: "RAZORPAY", confirm: true }, ip: null, readiness: readyAll, legacyDefault: null, client });
    expect(!res.ok && res.status).toBe(403);
  });
  it("owner switch writes the setting and an audit entry with before/after", async () => {
    const { state, client } = fakeClient("RAZORPAY");
    const res = await performGatewaySwitch({ actor: { id: "owner1", role: "SUPER_ADMIN", isOwner: true }, body: { activeGateway: null, confirm: true, note: "maintenance" }, ip: "127.0.0.1", readiness: readyAll, legacyDefault: null, client });
    expect(res.ok).toBe(true);
    expect(state.row?.activeGateway).toBeNull();
    expect(state.audits.length).toBe(1);
    const audit = state.audits[0]!;
    expect(audit.action).toBe("PAYMENT_GATEWAY_SWITCHED");
    expect(audit.actorId).toBe("owner1");
    expect((audit.before as { activeGateway: string }).activeGateway).toBe("RAZORPAY");
    expect((audit.after as { activeGateway: string | null }).activeGateway).toBeNull();
  });
  it("owner cannot activate a gateway that is not ready (fail closed, nothing written)", async () => {
    const { state, client } = fakeClient(null);
    const res = await performGatewaySwitch({ actor: { id: "owner1", role: "SUPER_ADMIN", isOwner: true }, body: { activeGateway: "RAZORPAY", confirm: true }, ip: null, readiness: () => ({ ready: false, configured: false, label: "Razorpay", missing: ["RAZORPAY_KEY_ID"] }), legacyDefault: null, client });
    expect(!res.ok && res.status).toBe(409);
    expect(state.row).toBeNull();
    expect(state.audits.length).toBe(0);
  });
  it("first-ever save records the legacy default as 'before'", async () => {
    const state = { row: null as { activeGateway: string | null } | null, audits: [] as Array<Record<string, unknown>> };
    const client: GatewaySwitchClient = { $transaction: async (fn) => fn({
      paymentGatewaySetting: { findUnique: async () => null, upsert: async (a: { create: { activeGateway: string | null } }) => { state.row = { activeGateway: a.create.activeGateway }; } },
      auditLog: { create: async (a: { data: Record<string, unknown> }) => { state.audits.push(a.data); } },
    } as never) };
    await performGatewaySwitch({ actor: { id: "o", role: "SUPER_ADMIN", isOwner: true }, body: { activeGateway: null, confirm: true }, ip: null, readiness: readyAll, legacyDefault: "RAZORPAY", client });
    expect((state.audits[0]!.before as { activeGateway: string }).activeGateway).toBe("RAZORPAY");
    expect(state.row?.activeGateway).toBeNull();
  });
});

describe("7. Razorpay readiness and launch gate", () => {
  it("keeps the RAZORPAY_ENABLED launch gate and detects test/live keys", () => {
    razorpayOn();
    expect(razorpayReadiness().ready).toBe(true);
    expect(razorpayReadiness().mode).toBe("TEST");
    process.env.RAZORPAY_KEY_ID = "rzp_live_x";
    expect(razorpayReadiness().mode).toBe("LIVE");
    delete process.env.RAZORPAY_ENABLED;
    expect(razorpayReadiness().ready).toBe(false);
  });
  it("legacy default keeps Razorpay active until the owner saves a choice", () => {
    razorpayOn();
    const r = resolveFromSelection(razorpayReadiness().launchFlag ? "RAZORPAY" : null);
    expect(r.ok && r.id).toBe("RAZORPAY");
  });
});

describe("8. Razorpay verify route keeps the verified capture path", () => {
  it("verify route checks signature + gateway capture and uses the shared lifecycle", () => {
    const src = readFileSync("src/app/api/checkout/razorpay/verify/route.ts", "utf8");
    expect(src.includes("verifyRazorpayPaymentSignature")).toBe(true);
    expect(src.includes("fetchRazorpayPayment")).toBe(true);
    expect(src.includes('gatewayPayment.status !== "captured"')).toBe(true);
    expect(src.includes('provider: "RAZORPAY"')).toBe(true);
    const lifecycle = readFileSync("src/lib/payments/confirm-payment.ts", "utf8");
    expect(lifecycle.includes('RAZORPAY: { source: "razorpay", human: "Razorpay", type: "RAZORPAY", dedupe: "razorpay" }')).toBe(true);
  });
  it("admin cannot hand-confirm an unpaid prepaid order; customers cannot cancel mid-verification", () => {
    expect(readFileSync("src/app/api/admin/orders/[id]/status/route.ts", "utf8").includes("ONLINE_PAYMENT_NOT_CAPTURED")).toBe(true);
    expect(readFileSync("src/app/api/customer/orders/[id]/actions/route.ts", "utf8").includes("PAYMENT_IN_VERIFICATION")).toBe(true);
  });
  it("the payment-status return token grants status reads only and is tamper-proof", () => {
    process.env.AUTH_SECRET = "x".repeat(40);
    const t = createPaymentStatusToken("JV-ORDER-1");
    expect(verifyPaymentStatusToken(t)?.orderNumber).toBe("JV-ORDER-1");
    const [payload, sig] = t.split(".");
    const forged = Buffer.from(JSON.stringify({ o: "JV-OTHER", e: 9999999999 })).toString("base64url");
    expect(verifyPaymentStatusToken(`${forged}.${sig}`)).toBeNull();
    expect(verifyPaymentStatusToken(`${payload}.${sig}x`)).toBeNull();
    expect(verifyPaymentStatusToken(t, Date.now() + 49 * 3600_000)).toBeNull();
  });
});

describe("9. migrations stay additive", () => {
  it("the payment gateway selector migration has no DROP / DELETE / destructive ALTER", () => {
    const sql = readFileSync("prisma/migrations/20261216090000_payment_gateway_selector/migration.sql", "utf8").replace(/--.*$/gm, "");
    expect(/\b(DROP|DELETE|TRUNCATE|RENAME)\b/i.test(sql)).toBe(false);
    expect(/ALTER\s+COLUMN/i.test(sql)).toBe(false);
  });
});

describe("rate limiting", () => {
  it("ignores spoofable x-forwarded-for unless a trusted proxy is declared", async () => {
    const { clientKey } = await import("../src/lib/rate-limit");
    const req = new Request("http://x/", { headers: { "x-forwarded-for": "1.2.3.4, 9.9.9.9" } });
    expect(clientKey(req)).toBe("direct");
    process.env.TRUST_PROXY_HEADERS = "true";
    expect(clientKey(req)).toBe("9.9.9.9");
    delete process.env.TRUST_PROXY_HEADERS;
  });
  it("blocks after the limit within the window and resets after it", () => {
    const now = 1_000_000;
    for (let i = 0; i < 3; i++) expect(rateLimit("t", 3, 1000, now).ok).toBe(true);
    expect(rateLimit("t", 3, 1000, now).ok).toBe(false);
    expect(rateLimit("t", 3, 1000, now + 1001).ok).toBe(true);
  });
});
