/**
 * Small fixed-window rate limiter (per server instance, in memory).
 * Good enough to slow down PIN guessing and password spraying on a single instance;
 * for strict limits across all Vercel instances, swap this for Upstash Redis / Vercel KV.
 */
type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  if (buckets.size > 5000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }
  b.count++;
  return { ok: b.count <= max, remaining: Math.max(0, max - b.count), retryAfterSec: Math.ceil((b.resetAt - now) / 1000) };
}

export function clientIp(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

/** Checks a bucket WITHOUT counting this request (e.g. only failed PIN guesses are counted). */
export function isRateLimited(key: string, max: number) {
  const b = buckets.get(key);
  const now = Date.now();
  if (!b || b.resetAt <= now || b.count < max) return { limited: false, retryAfterSec: 0 };
  return { limited: true, retryAfterSec: Math.ceil((b.resetAt - now) / 1000) };
}
