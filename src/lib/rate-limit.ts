/**
 * Lightweight in-memory sliding-window rate limiter for public intake endpoints.
 * Protects `/anamnese/[token]` from brute-force token guessing and submission spam.
 */
interface Bucket {
  timestamps: number[];
}

const buckets = new Map<string, Bucket>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSec: number;
}

export function checkRateLimit(
  key: string,
  options: { maxRequests: number; windowMs: number; nowMs?: number },
): RateLimitResult {
  const now = options.nowMs ?? Date.now();
  const windowStart = now - options.windowMs;

  const existing = buckets.get(key) ?? { timestamps: [] };
  existing.timestamps = existing.timestamps.filter((ts) => ts > windowStart);

  if (existing.timestamps.length >= options.maxRequests) {
    const oldest = existing.timestamps[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + options.windowMs - now) / 1000),
    );
    buckets.set(key, existing);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSec,
    };
  }

  existing.timestamps.push(now);
  buckets.set(key, existing);

  // Prevent unbounded growth on long-running servers
  if (buckets.size > 5000) {
    for (const [k, b] of buckets.entries()) {
      if (b.timestamps.every((ts) => ts <= windowStart)) {
        buckets.delete(k);
      }
    }
  }

  return {
    allowed: true,
    remaining: Math.max(0, options.maxRequests - existing.timestamps.length),
    retryAfterSec: 0,
  };
}

export function resetRateLimiter(): void {
  buckets.clear();
}
