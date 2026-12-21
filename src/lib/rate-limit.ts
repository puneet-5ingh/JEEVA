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
 * Like rateLimit, but when a key is blocked again and again the lockout grows:
 * lockoutsMs[0] for the first block, lockoutsMs[1] for the second, and so on (the last value repeats).
 * Strikes are forgotten 24 hours after the last block.
 */
const strikes = new Map<string, { count: number; until: number; lastStrikeAt: number }>();
const STRIKE_MEMORY_MS = 24 * 60 * 60 * 1000;

export function escalatingLimit(key: string, limit: number, windowMs: number, lockoutsMs: number[], now = Date.now()): { ok: boolean; retryAfterSeconds: number } {
  const current = strikes.get(key);
  if (current && current.until > now) return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((current.until - now) / 1000)) };
  const result = rateLimit(key, limit, windowMs, now);
  if (result.ok) return result;
  const previous = current && now - current.lastStrikeAt < STRIKE_MEMORY_MS ? current.count : 0;
  const count = previous + 1;
  const lockout = lockoutsMs[Math.min(count - 1, lockoutsMs.length - 1)] ?? windowMs;
  if (strikes.size >= MAX_KEYS) strikes.clear();
  strikes.set(key, { count, until: now + lockout, lastStrikeAt: now });
  buckets.delete(key); // the next window starts fresh once the lockout ends
  return { ok: false, retryAfterSeconds: Math.ceil(lockout / 1000) };
}
