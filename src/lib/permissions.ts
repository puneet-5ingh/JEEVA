/**
 * Staff permission catalogue. The owner (SUPER_ADMIN) implicitly has all
 * permissions. Staff (role ADMIN) get only the permissions on their AdminRole.
 *
 * Safety model: existing owner routes keep using getOwnerSession(), which
 * still admits SUPER_ADMIN only. Staff can reach a route only where it has been
 * explicitly opened with requireAdminPermission(). Finance, payouts, staff
 * management, security and integrations are never opened to staff.
 * "payments:read" is view-only (gateway status + masked payment monitoring);
 * switching the active payment gateway is SUPER_ADMIN only.
 */
export const PERMISSIONS = {
  "orders:read": "View orders and order details",
  "orders:update": "Change order status (confirm, process, pack)",
  "shipping:manage": "Book couriers, labels, manifests, tracking sync",
  "returns:manage": "Review returns and reverse pickups",
  "inventory:update": "Adjust stock levels",
  "warehouse:operate": "Pick, verify and pack parcels in the warehouse",
  "products:read": "View products",
  "support:manage": "Reply to customer support tickets",
  "payments:read": "View payment gateway status and payment monitoring (read-only)",
} as const;

export type Permission = keyof typeof PERMISSIONS;

export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];

export function isPermission(value: string): value is Permission {
  return Object.prototype.hasOwnProperty.call(PERMISSIONS, value);
}

/** Owner has everything; staff only what their role lists (unknown strings ignored). */
export function hasPermission(role: string, granted: readonly string[], needed: Permission): boolean {
  if (role === "SUPER_ADMIN") return true;
  if (role !== "ADMIN") return false;
  return granted.includes(needed);
}

/** Which admin pages staff may open, and the permission each needs. */
export const STAFF_PAGES: { prefix: string; permission: Permission }[] = [
  { prefix: "/admin/orders", permission: "orders:read" },
  { prefix: "/admin/shipping", permission: "shipping:manage" },
  { prefix: "/admin/returns", permission: "returns:manage" },
  { prefix: "/admin/inventory", permission: "inventory:update" },
  { prefix: "/admin/warehouse", permission: "warehouse:operate" },
  { prefix: "/admin/support", permission: "support:manage" },
  { prefix: "/admin/payments", permission: "payments:read" },
  { prefix: "/admin/settings/payment-gateway", permission: "payments:read" },
];
