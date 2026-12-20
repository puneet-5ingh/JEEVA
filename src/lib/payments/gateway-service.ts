import { db } from "@/lib/db";
import { createRazorpayOrder } from "@/lib/razorpay";
import {
  GATEWAY_LABEL,
  isOnlineGatewayId,
  type GatewayReadiness,
  type OnlineGatewayId,
  type OnlineSessionInput,
  type OnlineSessionResult,
  type PaymentGateway,
} from "@/lib/payments/types";

/**
 * PaymentGatewayService + ActiveGatewayResolver.
 *
 * Rules:
 *  - The active online gateway comes ONLY from the PaymentGatewaySetting row
 *    (written by SUPER_ADMIN). Nothing the browser sends can change it.
 *  - Fail closed: if the active gateway is not ready, online checkout is
 *    refused. There is no silent fallback to the other provider.
 *  - COD never goes through this service.
 */

export function razorpayReadiness(): GatewayReadiness {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() ?? "";
  const missing = ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"].filter((name) => !process.env[name]?.trim());
  const launchFlag = process.env.RAZORPAY_ENABLED?.trim().toLowerCase() === "true";
  return {
    id: "RAZORPAY",
    label: "Razorpay",
    configured: missing.length === 0,
    launchFlag,
    ready: missing.length === 0 && launchFlag,
    mode: keyId.startsWith("rzp_live_") ? "LIVE" : keyId.startsWith("rzp_test_") ? "TEST" : "UNKNOWN",
    missing,
  };
}

const razorpayGateway: PaymentGateway = {
  id: "RAZORPAY",
  readiness: razorpayReadiness,
  async createSession(input: OnlineSessionInput): Promise<OnlineSessionResult> {
    const order = await createRazorpayOrder({
      amountPaise: input.amountPaise,
      receipt: input.orderNumber,
      notes: { orderNumber: input.orderNumber, checkoutReference: input.idempotencyKey.slice(0, 40) },
    });
    return {
      gateway: "RAZORPAY",
      providerOrderId: order.id,
      providerStatus: order.status,
      client: { keyId: process.env.RAZORPAY_KEY_ID!.trim(), orderId: order.id, amount: input.amountPaise, currency: "INR" },
    };
  },
};

const REGISTRY: Record<OnlineGatewayId, PaymentGateway> = { RAZORPAY: razorpayGateway };

export function getGateway(id: OnlineGatewayId): PaymentGateway {
  return REGISTRY[id];
}

export function allReadiness(): GatewayReadiness[] {
  return [razorpayReadiness()];
}

/** Stored selection (may be null = online payments off). */
export async function getStoredActiveGateway(): Promise<OnlineGatewayId | null> {
  const row = await db.paymentGatewaySetting.findUnique({ where: { id: "default" }, select: { activeGateway: true } });
  if (row) return isOnlineGatewayId(row.activeGateway) ? row.activeGateway : null;
  // Backward compatibility: before the selector existed, Razorpay was the
  // only online gateway and was gated by RAZORPAY_ENABLED. Keep that behaviour
  // until the owner saves a choice.
  return razorpayReadiness().launchFlag ? "RAZORPAY" : null;
}

export type ResolvedGateway =
  | { ok: true; gateway: PaymentGateway; id: OnlineGatewayId; label: string }
  | { ok: false; id: OnlineGatewayId | null; reason: "ONLINE_DISABLED" | "GATEWAY_NOT_READY"; message: string };

/** ActiveGatewayResolver: the single place checkout asks "who takes this payment?". */
export function resolveFromSelection(selected: OnlineGatewayId | null): ResolvedGateway {
  if (!selected) {
    return { ok: false, id: null, reason: "ONLINE_DISABLED", message: "Online payment is currently unavailable. Please use Cash on Delivery." };
  }
  const gateway = REGISTRY[selected];
  if (!gateway.readiness().ready) {
    return {
      ok: false,
      id: selected,
      reason: "GATEWAY_NOT_READY",
      message: "Online payment is temporarily unavailable. Your bag is saved; please try again shortly or use Cash on Delivery.",
    };
  }
  return { ok: true, gateway, id: selected, label: GATEWAY_LABEL[selected] };
}

export async function resolveActiveGateway(): Promise<ResolvedGateway> {
  return resolveFromSelection(await getStoredActiveGateway());
}
