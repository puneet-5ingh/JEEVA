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
  "report.publish_internal": { level: "L1", label: "Internal report likhna" },
  "memory.propose": { level: "L1", label: "Memory mein fact propose karna" },
  "task.create_internal": { level: "L1", label: "Doosre agent ko task dena" },
  "draft.create": { level: "L1", label: "Draft banana (content, reply, message)" },
  "test.run_local": { level: "L1", label: "Localhost par test chalana" },
  "code.commit_team_branch": { level: "L1", label: "team/* branch par commit" },
  "alert.notify_owner": { level: "L1", label: "Owner ko alert bhejna" },
  "customer.message_template": { level: "L2", label: "Approved template se customer ko order update" },
  "social.post_scheduled": { level: "L2", label: "Approved content calendar ki post" },
  "github.pr_open": { level: "L2", label: "team/* branch se pull request kholna" },
  "deploy.pipeline_approved": { level: "L2", label: "Approved deploy pipeline chalana" },
  "ads.spend": { level: "L3", label: "Paid ads par kharcha" },
  "announcement.public": { level: "L3", label: "Public announcement" },
  "store.settings_update": { level: "L3", label: "Store settings badalna" },
  "product.live_update": { level: "L3", label: "Live product badalna" },
  "seller.suspend": { level: "L3", label: "Seller suspend karna" },
  "seller.message_new": { level: "L3", label: "Seller ko naya message" },
  "customer.message_new": { level: "L3", label: "Customer ko naya message" },
  "security.critical_change": { level: "L3", label: "Critical security badlav" },
  "deploy.production": { level: "L3", label: "Production deploy" },
  "social.post_publish": { level: "L3", label: "Social media par post publish" },
  "system.noop": { level: "L3", label: "Test approval (kuch nahi karta)" },
  "refund.create": { level: "NEVER", label: "Refund" },
  "payout.create": { level: "NEVER", label: "Seller payout" },
  "transfer.create": { level: "NEVER", label: "Paisa transfer" },
  "bank_details.update": { level: "NEVER", label: "Bank details badalna" },
  "data.destroy": { level: "NEVER", label: "Data ya tables mitana" },
  "secrets.rotate": { level: "NEVER", label: "Secrets ya keys badalna" },
  "security.disable": { level: "NEVER", label: "Security band karna" },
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
  if (approval.action !== action) return { ok: false, reason: "Approval kisi aur action ki hai." };
  if (approval.status !== "APPROVED") return { ok: false, reason: `Approval ${approval.status} hai, APPROVED nahi.` };
  if (approval.usedAt) return { ok: false, reason: "Approval pehle hi use ho chuki hai." };
  if (approval.expiresAt.getTime() <= now.getTime()) return { ok: false, reason: "Approval expire ho chuki hai." };
  if (approval.payloadHash !== approvalPayloadHash(approval.action, approval.payload)) return { ok: false, reason: "Saved payload badla gaya hai; hash match nahi hua." };
  if (approval.payloadHash !== approvalPayloadHash(action, payload)) return { ok: false, reason: "Payload approval wale payload se alag hai." };
  if (!approval.decisions.some((d) => d.decision === "APPROVED" && d.totpVerified)) return { ok: false, reason: "Owner ki 2FA wali approval nahi mili." };
  return { ok: true };
}

export function policyCovers(policies: PolicyLike[], action: string, now: Date): boolean {
  return policies.some((p) => p.actionType === action && p.enabled && (!p.validUntil || p.validUntil.getTime() > now.getTime()));
}

export function authorizeAction(input: AuthorizeInput): AuthorizeResult {
  if (!isAiActionId(input.action)) return { decision: "deny", reason: "Ye action catalog mein nahi hai." };
  const level = AI_ACTIONS[input.action].level;
  if (level === "NEVER") return { decision: "deny", reason: "Ye kaam AI system kabhi nahi karta; sirf owner khud karta hai." };
  if (input.paused) return { decision: "deny", reason: "AI Ops abhi paused hai." };
  if (!input.agent.enabled) return { decision: "deny", reason: "Agent band hai." };
  if (!isLevel(input.agent.maxLevel)) return { decision: "deny", reason: "Agent ka level sahi nahi hai." };
  if (LEVEL_RANK[level] > LEVEL_RANK[input.agent.maxLevel]) {
    return { decision: "deny", reason: `Ye ${level} action hai; agent sirf ${input.agent.maxLevel} tak propose kar sakta hai.` };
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
    reason: level === "L2" ? "Is kaam ki koi chalu L2 policy nahi; owner approval chahiye." : "L3 action: owner ki approval (2FA ke saath) chahiye.",
  };
}
