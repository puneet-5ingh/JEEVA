/**
 * Tool catalogue. An agent can only ever call tools listed here AND in its own
 * registry entry. Phase 1 defines the catalogue; the tools are implemented in
 * Phase 2+. There is deliberately no tool that refunds, pays out, transfers
 * money, changes bank details, deletes data or touches secrets.
 */
export const AI_TOOLS = {
  "db.orders.read": { level: "L1", label: "Orders and order items (read-only, masked)" },
  "db.payments.read": { level: "L1", label: "Payments (read-only)" },
  "db.refunds.read": { level: "L1", label: "Refunds (read-only)" },
  "db.ledger.read": { level: "L1", label: "Seller ledger, payouts and COD remittance (read-only)" },
  "db.products.read": { level: "L1", label: "Products, variants and categories (read-only)" },
  "db.inventory.read": { level: "L1", label: "Stock and warehouse levels (read-only)" },
  "db.sellers.read": { level: "L1", label: "Sellers and applications (no bank or KYC data)" },
  "db.support.read": { level: "L1", label: "Support tickets, disputes and questions (read-only)" },
  "db.reviews.read": { level: "L1", label: "Reviews and ratings (read-only)" },
  "db.shipments.read": { level: "L1", label: "Shipments, returns and SLA (read-only)" },
  "db.analytics.read": { level: "L1", label: "Visitor sessions, searches and product views (read-only)" },
  "db.audit.read": { level: "L1", label: "Marketplace audit log and admin sessions (read-only)" },
  "db.staff.read": { level: "L1", label: "Staff roles and permissions (read-only)" },
  "db.customers.masked": { level: "L1", label: "Customers with masked email and phone" },
  "razorpay.payments.fetch": { level: "L1", label: "Razorpay payments and orders (fetch only)" },
  "razorpay.settlements.fetch": { level: "L1", label: "Razorpay settlements (fetch only)" },
  "razorpay.refunds.fetch": { level: "L1", label: "Razorpay refund status (fetch only)" },
  "reconciliation.run": { level: "L1", label: "Run JEEVA reconciliation rules" },
  "tax.report.read": { level: "L1", label: "GST / tax report (read-only)" },
  "shiprocket.tracking.read": { level: "L1", label: "Shiprocket tracking (read-only)" },
  "health.check": { level: "L1", label: "Site health endpoints" },
  "host.metrics.read": { level: "L1", label: "Server CPU, RAM, disk and container status" },
  "backups.status": { level: "L1", label: "Backup logs and sizes" },
  "cron.heartbeat.read": { level: "L1", label: "Cron job heartbeats" },
  "github.repo.read": { level: "L1", label: "Read the JEEVA repository" },
  "code.branch.write": { level: "L1", label: "Commit on team/* branches only" },
  "github.pr.create": { level: "L2", label: "Open a pull request from a team/* branch" },
  "tests.run.local": { level: "L1", label: "Run type check, lint and tests on localhost" },
  "browser.localhost": { level: "L1", label: "Browse localhost or test mode only" },
  "searchconsole.read": { level: "L1", label: "Google Search Console data" },
  "social.insights.read": { level: "L1", label: "Instagram, Facebook and YouTube insights" },
  "social.draft.create": { level: "L1", label: "Create social post drafts (not published)" },
  "web.research": { level: "L1", label: "Public web research" },
  "draft.write": { level: "L1", label: "Write drafts (replies, messages, content, documents)" },
  "memory.read": { level: "L1", label: "Read company memory (own domains)" },
  "memory.propose": { level: "L1", label: "Propose a memory fact (needs verification)" },
  "report.write": { level: "L1", label: "Write internal reports" },
  "task.message": { level: "L1", label: "Message or hand off on the task board" },
  "task.create": { level: "L1", label: "Create tasks for other agents" },
  "approval.request": { level: "L1", label: "Ask the owner for an L2/L3 approval" },
  "alert.owner": { level: "L1", label: "Send an alert to the owner only" },
} as const;

export type AiToolId = keyof typeof AI_TOOLS;

export function isAiToolId(value: string): value is AiToolId {
  return Object.prototype.hasOwnProperty.call(AI_TOOLS, value);
}

/** Words that must never appear in a tool name: money movement, destruction, secrets. */
export const FORBIDDEN_TOOL_WORDS = ["refund.create", "payout", "transfer", "bank", "delete", "drop", "destroy", "secret", "password"] as const;
