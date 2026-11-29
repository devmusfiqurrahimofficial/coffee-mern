import { ApiError } from "./http";

// Fixed-window counters. With UPSTASH_REDIS_REST_URL and
// UPSTASH_REDIS_REST_TOKEN set, counts are shared by every server instance
// through Upstash Redis (plain REST calls, no SDK). Without them, or if Redis
// is unreachable, each instance counts in memory on its own.
const windows = new Map<string, { count: number; resetAt: number }>();
const MAX_TRACKED_KEYS = 10_000;
const REDIS_TIMEOUT_MS = 1_000;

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

interface Hit {
  count: number;
  resetAt: number;
}

function countInMemory(id: string, windowMs: number, now: number): Hit {
  let entry = windows.get(id);
  if (!entry || now >= entry.resetAt) {
    if (windows.size >= MAX_TRACKED_KEYS) pruneExpired(now);
    entry = { count: 0, resetAt: now + windowMs };
    windows.set(id, entry);
  }
  entry.count += 1;
  return entry;
}

/** Returns null when Redis isn't configured or doesn't answer in time. */
async function countInRedis(id: string, windowMs: number, now: number): Promise<Hit | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  // One key per window, so the counter never needs resetting.
  const windowStart = now - (now % windowMs);
  const resetAt = windowStart + windowMs;
  const redisKey = `ratelimit:${id}:${windowStart}`;

  try {
    const response = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([
        ["INCR", redisKey],
        ["PEXPIREAT", redisKey, String(resetAt + 1_000)],
      ]),
      signal: AbortSignal.timeout(REDIS_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Upstash responded ${response.status}`);
    const [incr] = (await response.json()) as [{ result?: number; error?: string }];
    if (typeof incr?.result !== "number") throw new Error(incr?.error || "Unexpected Upstash reply");
    return { count: incr.result, resetAt };
  } catch (error) {
    console.warn("Rate limit: Redis unavailable, counting in memory:", (error as Error).message);
    return null;
  }
}

/** Throws a 429 ApiError when the caller has used up the bucket. */
export async function enforceRateLimit(request: Request, { key, limit, windowMs }: RateLimitOptions): Promise<void> {
  const now = Date.now();
  const id = `${key}:${getClientIp(request)}`;

  const hit = (await countInRedis(id, windowMs, now)) ?? countInMemory(id, windowMs, now);
  if (hit.count > limit) {
    const retryAfter = Math.max(1, Math.ceil((hit.resetAt - now) / 1000));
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
