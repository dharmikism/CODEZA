import "server-only";

/**
 * Minimal in-memory sliding-window limiter (single web process: fine for the MVP).
 * Move to Redis when running more than one instance.
 */
const buckets = new Map<string, number[]>();

function recent(key: string, windowMs: number, now: number) {
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  buckets.set(key, hits);
  return hits;
}

function gc(windowMs: number, now: number) {
  if (buckets.size <= 10_000) return;
  for (const [k, v] of buckets) if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
}

/** Counts this call and reports whether the key is over `limit` hits per window. */
export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const hits = recent(key, windowMs, now);
  if (hits.length >= limit) return { ok: false, retryAfterSec: Math.ceil((windowMs - (now - hits[0])) / 1000) };
  hits.push(now);
  gc(windowMs, now);
  return { ok: true, retryAfterSec: 0 };
}

/** Checks a key without counting (pair with `recordHit`, e.g. to count only failures). */
export function isLimited(key: string, limit: number, windowMs: number): { limited: boolean; retryAfterSec: number } {
  const now = Date.now();
  const hits = recent(key, windowMs, now);
  return hits.length >= limit
    ? { limited: true, retryAfterSec: Math.ceil((windowMs - (now - hits[0])) / 1000) }
    : { limited: false, retryAfterSec: 0 };
}

export function recordHit(key: string) {
  const now = Date.now();
  const hits = buckets.get(key) ?? [];
  hits.push(now);
  buckets.set(key, hits);
}

/**
 * The client's address, as far as we can trust it.
 * Only with TRUST_PROXY=true (a reverse proxy that appends the real address) is
 * X-Forwarded-For used, and then its right-most entry, the one the proxy added.
 * Without a proxy the header is client-controlled, so every request shares one key.
 */
export function clientIp(req: Request): string {
  if (process.env.TRUST_PROXY !== "true") return "direct";
  const xff = req.headers.get("x-forwarded-for");
  const last = xff?.split(",").map((s) => s.trim()).filter(Boolean).at(-1);
  return last || req.headers.get("x-real-ip") || "unknown";
}

/** Per-IP limits are shared by everyone when the IP is unknown, so scale them up. */
export function ipLimit(base: number, ip: string): number {
  return ip === "direct" ? base * 10 : base;
}
