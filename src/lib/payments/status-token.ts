import { createHmac, timingSafeEqual } from "node:crypto";
import { getAuthSecret } from "@/lib/env";

/**
 * Signed, short-lived reference that lets the customer's browser read the
 * payment status of ONE order (bound to its order number) after returning from a hosted checkout.
 * It grants read-only status, never payment success: the server always
 * re-verifies with the provider.
 */
const LIFETIME_SECONDS = 48 * 60 * 60;
const DOMAIN = "jeeva-payment-status:v1:";

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(DOMAIN + payload).digest("base64url");
}

export function createPaymentStatusToken(orderNumber: string, nowMs = Date.now(), secret = getAuthSecret()): string {
  const payload = Buffer.from(JSON.stringify({ o: orderNumber, e: Math.floor(nowMs / 1000) + LIFETIME_SECONDS })).toString("base64url");
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyPaymentStatusToken(token: string, nowMs = Date.now(), secret = getAuthSecret()): { orderNumber: string } | null {
  if (typeof token !== "string" || token.length > 600) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload, secret));
  const provided = Buffer.from(signature);
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { o?: unknown; e?: unknown };
    if (typeof data.o !== "string" || typeof data.e !== "number") return null;
    if (data.e * 1000 < nowMs) return null;
    return { orderNumber: data.o };
  } catch {
    return null;
  }
}
