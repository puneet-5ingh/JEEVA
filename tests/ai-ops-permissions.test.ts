import { describe, expect, it } from "vitest";
import { AI_ACTIONS, approvalIsValid, approvalPayloadHash, authorizeAction, type ApprovalLike } from "@/lib/ai-ops/levels";

const now = new Date("2026-12-24T12:00:00Z");
const agent = (maxLevel: string, enabled = true) => ({ maxLevel, enabled });
const payload = { orderId: "o1", template: "shipped" };
const approval = (over: Partial<ApprovalLike> = {}): ApprovalLike => ({
  action: "customer.message_new",
  payload,
  payloadHash: approvalPayloadHash("customer.message_new", payload),
  status: "APPROVED",
  expiresAt: new Date(now.getTime() + 3_600_000),
  usedAt: null,
  decisions: [{ decision: "APPROVED", totpVerified: true }],
  ...over,
});

describe("AI permission engine", () => {
  it("allows L1 actions for an enabled agent", () => {
    expect(authorizeAction({ agent: agent("L1"), action: "report.publish_internal", payload: {}, paused: false, now })).toMatchObject({ decision: "allow", via: "L1" });
  });

  it("never allows money movement, bank changes, destruction or secrets, at any level", () => {
    const never = Object.entries(AI_ACTIONS).filter(([, def]) => def.level === "NEVER").map(([id]) => id);
    expect(never).toEqual(expect.arrayContaining(["refund.create", "payout.create", "transfer.create", "bank_details.update", "data.destroy", "secrets.rotate", "security.disable"]));
    for (const action of never) {
      expect(authorizeAction({ agent: agent("L3"), action, payload: {}, paused: false, now, approval: approval({ action }) }).decision).toBe("deny");
    }
  });

  it("denies unknown actions, paused system and disabled agents", () => {
    expect(authorizeAction({ agent: agent("L3"), action: "anything.else", payload: {}, paused: false, now }).decision).toBe("deny");
    expect(authorizeAction({ agent: agent("L3"), action: "report.publish_internal", payload: {}, paused: true, now }).decision).toBe("deny");
    expect(authorizeAction({ agent: agent("L3", false), action: "report.publish_internal", payload: {}, paused: false, now }).decision).toBe("deny");
  });

  it("denies actions above the agent's level", () => {
    expect(authorizeAction({ agent: agent("L1"), action: "deploy.production", payload: {}, paused: false, now }).decision).toBe("deny");
  });

  it("needs approval for L3 and allows it only with a valid owner approval", () => {
    expect(authorizeAction({ agent: agent("L3"), action: "customer.message_new", payload, paused: false, now }).decision).toBe("needs_approval");
    expect(authorizeAction({ agent: agent("L3"), action: "customer.message_new", payload, paused: false, now, approval: approval() })).toMatchObject({ decision: "allow", via: "approval" });
  });

  it("L2 runs inside an enabled, unexpired policy; otherwise it needs approval", () => {
    const policy = { actionType: "customer.message_template", enabled: true, validUntil: new Date(now.getTime() + 86_400_000) };
    expect(authorizeAction({ agent: agent("L2"), action: "customer.message_template", payload: {}, paused: false, now, policies: [policy] })).toMatchObject({ decision: "allow", via: "policy" });
    expect(authorizeAction({ agent: agent("L2"), action: "customer.message_template", payload: {}, paused: false, now, policies: [{ ...policy, enabled: false }] }).decision).toBe("needs_approval");
    expect(authorizeAction({ agent: agent("L2"), action: "customer.message_template", payload: {}, paused: false, now, policies: [{ ...policy, validUntil: new Date(now.getTime() - 1) }] }).decision).toBe("needs_approval");
  });
});

describe("approval validity", () => {
  it("binds the approval to the exact payload", () => {
    expect(approvalIsValid(approval(), "customer.message_new", { ...payload, template: "refund-sent" }, now).ok).toBe(false);
    expect(approvalIsValid(approval(), "customer.message_new", { template: "shipped", orderId: "o1" }, now).ok).toBe(true);
  });

  it("rejects used, expired, unapproved, tampered or non-2FA approvals", () => {
    expect(approvalIsValid(approval({ usedAt: now }), "customer.message_new", payload, now).ok).toBe(false);
    expect(approvalIsValid(approval({ expiresAt: now }), "customer.message_new", payload, now).ok).toBe(false);
    expect(approvalIsValid(approval({ status: "PENDING" }), "customer.message_new", payload, now).ok).toBe(false);
    expect(approvalIsValid(approval({ payload: { orderId: "o2", template: "shipped" } }), "customer.message_new", payload, now).ok).toBe(false);
    expect(approvalIsValid(approval({ decisions: [{ decision: "APPROVED", totpVerified: false }] }), "customer.message_new", payload, now).ok).toBe(false);
    expect(approvalIsValid(approval(), "seller.message_new", payload, now).ok).toBe(false);
  });

  it("hash does not depend on key order", () => {
    expect(approvalPayloadHash("x", { a: 1, b: { c: 2, d: 3 } })).toBe(approvalPayloadHash("x", { b: { d: 3, c: 2 }, a: 1 }));
  });
});
