import { createHash, randomInt, timingSafeEqual } from "node:crypto";

/** Orders at or above this total (paise, ₹2,000) need the customer to confirm by email code. */
export const COD_VERIFY_THRESHOLD_PAISE = 200_000;
export const COD_OTP_TTL_MINUTES = 10;
export const COD_OTP_MAX_ATTEMPTS = 5;
export const COD_RESEND_COOLDOWN_MS = 60_000;
export const COD_RESEND_HOURLY_LIMIT = 5;

/**
 * A COD order needs confirmation when it is high value, or the same email has a
 * previously cancelled COD order (a common pattern of fake or abandoned COD orders).
 */
export function requiresCodVerification(input: { totalPaise: number; priorCancelledCodOrders: number }): boolean {
  return input.totalPaise >= COD_VERIFY_THRESHOLD_PAISE || input.priorCancelledCodOrders >= 1;
}

export function codIdentifier(orderId: string): string {
  return `cod:${orderId}`;
}

export function generateCodOtp(): string {
  return String(randomInt(100000, 1000000));
}

export function hashCodOtp(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

/** Constant-time comparison of a typed code against the stored hash. */
export function codOtpMatches(code: string, storedHash: string): boolean {
  const typed = Buffer.from(hashCodOtp(code));
  const stored = Buffer.from(storedHash);
  return typed.length === stored.length && timingSafeEqual(typed, stored);
}
