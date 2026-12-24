import { canonicalJson, sha256Hex } from "./canonical";

/**
 * Permission engine. The level of an action is fixed here in code, never by an
 * agent. L1 = the agent does it; L2 = only inside an owner-approved policy;
 * L3 = one owner approval (with 2FA) per exact action + payload; NEVER = not in
 * the AI system at any level (the owner does it himself).
 */
export const LEVELS = ["L1", "L2", "L3"] as const;
export type Level = (typeof LEVELS)[number];
export const LEVEL_RANK: Record<Level, number> = { L1: 1, L2: 2, L3: 3 };

export function isLevel(value: string): value is Level {
  return (LEVELS as readonly string[]).includes(value);
}

export const APPROVAL_TTL_HOURS = 24;

export const AI_ACTIONS = {
  "report.publish_internal": { level: "L1", label: "Write an internal report" },
  "memory.propose": { level: "L1", label: "Propose a memory fact" },
  "task.create_internal": { level: "L1", label: "Assign a task to another agent" },
  "draft.create": { level: "L1", label: "Create a draft (content, reply, message)" },
  "test.run_local": { level: "L1", label: "Run tests on localhost" },
  "code.commit_team_branch": { level: "L1", label: "Commit on a team/* branch" },
  "alert.notify_owner": { level: "L1", label: "Send an alert to the owner" },
  "customer.message_template": { level: "L2", label: "Order update to a customer from an approved template" },
  "social.post_scheduled": { level: "L2", label: "Post from the approved content calendar" },
  "github.pr_open": { level: "L2", label: "Open a pull request from a team/* branch" },
  "deploy.pipeline_approved": { level: "L2", label: "Run the approved deploy pipeline" },
  "ads.spend": { level: "L3", label: "Spend on paid ads" },
  "announcement.public": { level: "L3", label: "Public announcement" },
  "store.settings_update": { level: "L3", label: "Change store settings" },
  "product.live_update": { level: "L3", label: "Change a live product" },
  "seller.suspend": { level: "L3", label: "Suspend a seller" },
  "seller.message_new": { level: "L3", label: "New message to a seller" },
  "customer.message_new": { level: "L3", label: "New message to a customer" },
  "security.critical_change": { level: "L3", label: "Critical security change" },
  "deploy.production": { level: "L3", label: "Production deploy" },
  "social.post_publish": { level: "L3", label: "Publish a social media post" },
  "system.noop": { level: "L3", label: "Test approval (does nothing)" },
  "refund.create": { level: "NEVER", label: "Refund" },
  "payout.create": { level: "NEVER", label: "Seller payout" },
  "transfer.create": { level: "NEVER", label: "Money transfer" },
  "bank_details.update": { level: "NEVER", label: "Change bank details" },
  "data.destroy": { level: "NEVER", label: "Delete data or tables" },
  "secrets.rotate": { level: "NEVER", label: "Change secrets or keys" },
  "security.disable": { level: "NEVER", label: "Disable security" },
} as const satisfies Record<string, { level: Level | "NEVER"; label: string }>;

export type AiActionId = keyof typeof AI_ACTIONS;

export function isAiActionId(value: string): value is AiActionId {
  return Object.prototype.hasOwnProperty.call(AI_ACTIONS, value);
}

/** sha256 of the canonical {action, payload}. Binds an approval to one exact action. */
export function approvalPayloadHash(action: string, payload: unknown): string {
  return sha256Hex(canonicalJson({ action, payload }));
}

export type PolicyLike = { actionType: string; enabled: boolean; validUntil: Date | null };

export type ApprovalLike = {
  action: string;
  payload: unknown;
  payloadHash: string;
  status: string;
  expiresAt: Date;
  usedAt: Date | null;
  decisions: { decision: string; totpVerified: boolean }[];
};

export type AuthorizeInput = {
  agent: { maxLevel: string; enabled: boolean };
  action: string;
  payload: unknown;
  paused: boolean;
  now: Date;
  policies?: PolicyLike[];
  approval?: ApprovalLike | null;
};

export type AuthorizeResult =
  | { decision: "allow"; level: Level; via: "L1" | "policy" | "approval" }
  | { decision: "needs_approval"; level: Level; reason: string }
  | { decision: "deny"; reason: string };

export function approvalIsValid(approval: ApprovalLike, action: string, payload: unknown, now: Date): { ok: true } | { ok: false; reason: string } {
  if (approval.action !== action) return { ok: false, reason: "The approval is for a different action." };
  if (approval.status !== "APPROVED") return { ok: false, reason: `Approval is ${approval.status}, not APPROVED.` };
  if (approval.usedAt) return { ok: false, reason: "The approval has already been used." };
  if (approval.expiresAt.getTime() <= now.getTime()) return { ok: false, reason: "The approval has expired." };
  if (approval.payloadHash !== approvalPayloadHash(approval.action, approval.payload)) return { ok: false, reason: "The stored payload was changed; the hash does not match." };
  if (approval.payloadHash !== approvalPayloadHash(action, payload)) return { ok: false, reason: "The payload differs from the approved payload." };
  if (!approval.decisions.some((d) => d.decision === "APPROVED" && d.totpVerified)) return { ok: false, reason: "No owner approval with 2FA was found." };
  return { ok: true };
}

export function policyCovers(policies: PolicyLike[], action: string, now: Date): boolean {
  return policies.some((p) => p.actionType === action && p.enabled && (!p.validUntil || p.validUntil.getTime() > now.getTime()));
}

export function authorizeAction(input: AuthorizeInput): AuthorizeResult {
  if (!isAiActionId(input.action)) return { decision: "deny", reason: "This action is not in the catalogue." };
  const level = AI_ACTIONS[input.action].level;
  if (level === "NEVER") return { decision: "deny", reason: "The AI system never does this; only the owner can." };
  if (input.paused) return { decision: "deny", reason: "AI Ops is paused." };
  if (!input.agent.enabled) return { decision: "deny", reason: "The agent is disabled." };
  if (!isLevel(input.agent.maxLevel)) return { decision: "deny", reason: "The agent level is invalid." };
  if (LEVEL_RANK[level] > LEVEL_RANK[input.agent.maxLevel]) {
    return { decision: "deny", reason: `This is an ${level} action; the agent can only propose up to ${input.agent.maxLevel}.` };
  }
  if (level === "L1") return { decision: "allow", level, via: "L1" };
  if (level === "L2" && policyCovers(input.policies ?? [], input.action, input.now)) return { decision: "allow", level, via: "policy" };
  if (input.approval) {
    const check = approvalIsValid(input.approval, input.action, input.payload, input.now);
    if (check.ok) return { decision: "allow", level, via: "approval" };
    return { decision: "needs_approval", level, reason: check.reason };
  }
  return {
    decision: "needs_approval",
    level,
    reason: level === "L2" ? "No active L2 policy covers this; owner approval is required." : "L3 action: owner approval with 2FA is required.",
  };
}
