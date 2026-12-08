import { createHmac, timingSafeEqual } from "crypto";
import { getAuthSecret } from "@/lib/env";

const TOKEN_LIFETIME_SECONDS = 180 * 24 * 60 * 60;

function sign(payload: string): string {
  return createHmac("sha256", getAuthSecret())
    .update(payload)
    .digest("base64url");
}

export function createOrderTrackingToken(
  orderId: string,
  placedAt: Date,
): string {
  const exp =
    Math.floor(placedAt.getTime() / 1000) + TOKEN_LIFETIME_SECONDS;

  const payload = Buffer.from(
    JSON.stringify({ orderId, exp }),
  ).toString("base64url");

  return `${payload}.${sign(payload)}`;
}

export function verifyOrderTrackingToken(
  token: string,
): { orderId: string } | null {
  try {
    if (token.length > 2048) return null;

    const parts = token.split(".");
    if (parts.length !== 2) return null;

    const payload = parts[0];
    const suppliedSignature = parts[1];

    if (!payload || !suppliedSignature) return null;

    const expectedSignature = sign(payload);
    const supplied = Buffer.from(suppliedSignature, "base64url");
    const expected = Buffer.from(expectedSignature, "base64url");

    if (
      supplied.length !== expected.length ||
      !timingSafeEqual(supplied, expected)
    ) {
      return null;
    }

    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { orderId?: unknown; exp?: unknown };

    if (
      typeof decoded.orderId !== "string" ||
      typeof decoded.exp !== "number" ||
      !Number.isSafeInteger(decoded.exp) ||
      decoded.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return { orderId: decoded.orderId };
  } catch {
    return null;
  }
}

