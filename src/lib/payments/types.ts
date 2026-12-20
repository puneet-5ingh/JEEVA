/**
 * Shared internal contract for JEEVA online payment gateways.
 *
 * The online provider (Razorpay) is described by this shape so
 * the checkout, admin selector and monitoring screens never branch on raw
 * environment variables. Provider-specific references stay on the Payment row
 * (providerOrderId / providerPaymentId / providerStatus).
 */
export const ONLINE_GATEWAYS = ["RAZORPAY"] as const;
export type OnlineGatewayId = (typeof ONLINE_GATEWAYS)[number];

export function isOnlineGatewayId(value: unknown): value is OnlineGatewayId {
  return typeof value === "string" && (ONLINE_GATEWAYS as readonly string[]).includes(value);
}

export const GATEWAY_LABEL: Record<OnlineGatewayId, string> = {
  RAZORPAY: "Razorpay",
};

export type GatewayMode = "TEST" | "LIVE" | "UNKNOWN";

/** Server-side readiness of one provider. Never contains secret values. */
export type GatewayReadiness = {
  id: OnlineGatewayId;
  label: string;
  /** All required credential variables are present on the server. */
  configured: boolean;
  /** Server launch flag (RAZORPAY_ENABLED) is "true". */
  launchFlag: boolean;
  /** configured && launchFlag: the provider is allowed to take payments. */
  ready: boolean;
  mode: GatewayMode;
  /** Names of missing env variables (names only, never values). */
  missing: string[];
};

export type OnlineSessionInput = {
  orderNumber: string;
  amountPaise: number;
  idempotencyKey: string;
  returnUrl: string;
};

/** What the browser needs to continue payment. Contains no secrets. */
export type OnlineSessionResult =
  | { gateway: "RAZORPAY"; providerOrderId: string; providerStatus: string; client: { keyId: string; orderId: string; amount: number; currency: "INR" } };

export interface PaymentGateway {
  id: OnlineGatewayId;
  readiness(): GatewayReadiness;
  createSession(input: OnlineSessionInput): Promise<OnlineSessionResult>;
}
