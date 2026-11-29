import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rateLimit";

const fromIp = (ip: string) => new Request("http://localhost/api/orders", { headers: { "x-real-ip": ip } });

const statusOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return 200;
  } catch (error) {
    return error instanceof ApiError ? error.status : 500;
  }
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("rate limiting", () => {
  it("counts in memory per bucket and IP when Redis is not configured", async () => {
    const options = { key: "test-memory", limit: 2, windowMs: 60_000 };
    expect(await statusOf(enforceRateLimit(fromIp("1.1.1.1"), options))).toBe(200);
    expect(await statusOf(enforceRateLimit(fromIp("1.1.1.1"), options))).toBe(200);
    expect(await statusOf(enforceRateLimit(fromIp("1.1.1.1"), options))).toBe(429);
    expect(await statusOf(enforceRateLimit(fromIp("2.2.2.2"), options))).toBe(200);
  });

  it("uses the shared Redis count when Upstash is configured", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
    const fetchMock = vi.fn(async () => Response.json([{ result: 11 }, { result: 1 }]));
    vi.stubGlobal("fetch", fetchMock);

    const status = await statusOf(enforceRateLimit(fromIp("3.3.3.3"), { key: "test-redis", limit: 10, windowMs: 60_000 }));
    expect(status).toBe(429);
    expect(fetchMock).toHaveBeenCalledWith("https://redis.example/pipeline", expect.objectContaining({ method: "POST" }));
  });

  it("falls back to memory when Redis fails", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("down", { status: 500 })));
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const options = { key: "test-fallback", limit: 1, windowMs: 60_000 };
    expect(await statusOf(enforceRateLimit(fromIp("4.4.4.4"), options))).toBe(200);
    expect(await statusOf(enforceRateLimit(fromIp("4.4.4.4"), options))).toBe(429);
  });
});
