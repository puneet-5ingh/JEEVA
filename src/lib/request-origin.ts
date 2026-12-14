import { timingSafeEqual } from "node:crypto";

/**
 * Same-origin guard for state-changing requests (defence in depth against CSRF,
 * in addition to SameSite cookies). Returns true only when the request Origin
 * header matches APP_URL exactly.
 */
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  const appUrl = process.env.APP_URL;
  if (!origin || !appUrl) return false;
  try {
    return new URL(origin).origin === new URL(appUrl).origin;
  } catch {
    return false;
  }
}

/** Constant-time comparison for shared secrets (cron/worker/webhook secrets). */
export function secretsMatch(provided: string | null | undefined, expected: string | null | undefined): boolean {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
