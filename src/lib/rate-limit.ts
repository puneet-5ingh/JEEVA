/**
 * Small fixed-window rate limiter (per server process).
 *
 * Good enough for a single Node server / local dev. Behind several instances
 * each instance counts separately; a shared store (Redis) would be needed for
 * a strict global limit. Keys must not contain secrets.
 */
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();
const MAX_KEYS = 20000;

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): { ok: boolean; retryAfterSeconds: number } {
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    if (buckets.size >= MAX_KEYS) {
      for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
      if (buckets.size >= MAX_KEYS) buckets.clear();
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterSeconds: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)) };
  return { ok: true, retryAfterSeconds: 0 };
}

/**
 * Best-effort client key. Only used for throttling/audit, never for authorisation.
 * x-forwarded-for is client-controlled unless a trusted proxy overwrites it, so
 * it is only honoured when TRUST_PROXY_HEADERS="true" (set this behind Vercel,
 * Nginx or Cloudflare). We take the LAST hop, which the proxy appended.
 */
export function clientKey(request: Request): string {
  if (process.env.TRUST_PROXY_HEADERS?.trim().toLowerCase() !== "true") return "direct";
  const hops = request.headers.get("x-forwarded-for")?.split(",").map((h) => h.trim()).filter(Boolean) ?? [];
  return (request.headers.get("x-real-ip") || hops[hops.length - 1] || "direct").slice(0, 64);
}

export function resetRateLimitsForTests() {
  buckets.clear();
}


/**
 * Lockout that counts failed attempts only. Every `failuresPerStage` failures start the next lockout:
 * lockoutsMs[0] after the first stage, lockoutsMs[1] after the second, and so on (the last value repeats).
 * A success clears the count with clearFailures. Failures are forgotten 24 hours after the last one.
 */
type FailureRecord = { failures: number; lockedUntil: number; lastFailureAt: number };
const failureRecords = new Map<string, FailureRecord>();
const FAILURE_MEMORY_MS = 24 * 60 * 60 * 1000;

/** Seconds left on a lockout, 0 when the key is free to try. */
export function lockoutRemaining(key: string, now = Date.now()): number {
  const record = failureRecords.get(key);
  if (!record || record.lockedUntil <= now) return 0;
  return Math.ceil((record.lockedUntil - now) / 1000);
}

/** Records one failed attempt and returns the seconds of lockout it started (0 if none). */
export function recordFailure(key: string, failuresPerStage: number, lockoutsMs: number[], now = Date.now()): number {
  const previous = failureRecords.get(key);
  const fresh = previous !== undefined && now - previous.lastFailureAt < FAILURE_MEMORY_MS;
  const failures = (fresh ? previous.failures : 0) + 1;
  let lockedUntil = fresh ? previous.lockedUntil : 0;
  if (failures % failuresPerStage === 0) {
    const stage = failures / failuresPerStage;
    lockedUntil = now + (lockoutsMs[Math.min(stage - 1, lockoutsMs.length - 1)] ?? 0);
  }
  if (failureRecords.size >= MAX_KEYS) failureRecords.clear();
  failureRecords.set(key, { failures, lockedUntil, lastFailureAt: now });
  return Math.max(0, Math.ceil((lockedUntil - now) / 1000));
}

export function clearFailures(key: string) {
  failureRecords.delete(key);
}
