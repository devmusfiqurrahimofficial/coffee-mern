import { ApiError } from "./http";

// Fixed-window counter kept in memory. Each server instance counts on its
// own, so on multi-instance hosts this is a per-instance limit. Swap the Map
// for Redis (e.g. Upstash) if a hard global limit is ever needed.
const windows = new Map<string, { count: number; resetAt: number }>();
const MAX_TRACKED_KEYS = 10_000;

function getClientIp(request: Request): string {
  // Vercel and most proxies set x-real-ip to the connecting client, and
  // overwrite x-forwarded-for, so the first entry is trustworthy there.
  return (
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

interface RateLimitOptions {
  /** Bucket name, e.g. "orders". Each bucket is counted separately. */
  key: string;
  limit: number;
  windowMs: number;
}

/** Throws a 429 ApiError when the caller has used up the bucket. */
export function enforceRateLimit(request: Request, { key, limit, windowMs }: RateLimitOptions): void {
  const now = Date.now();
  const id = `${key}:${getClientIp(request)}`;

  let entry = windows.get(id);
  if (!entry || now >= entry.resetAt) {
    if (windows.size >= MAX_TRACKED_KEYS) pruneExpired(now);
    entry = { count: 0, resetAt: now + windowMs };
    windows.set(id, entry);
  }

  entry.count += 1;
  if (entry.count > limit) {
    const retryAfter = Math.ceil((entry.resetAt - now) / 1000);
    throw new ApiError(429, "Too many requests. Please try again later.", {
      "Retry-After": String(retryAfter),
    });
  }
}

function pruneExpired(now: number) {
  for (const [id, entry] of windows) {
    if (now >= entry.resetAt) windows.delete(id);
  }
}
