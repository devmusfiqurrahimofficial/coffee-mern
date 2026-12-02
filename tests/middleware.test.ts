import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { isPublicApi, isPublicPage, middleware } from "@/middleware";
import { signAccessToken } from "@/lib/tokens";

beforeEach(() => {
  process.env.JWT_SECRET = "test-secret-that-is-definitely-longer-than-32-chars";
});

const req = (path: string, init: { method?: string; cookie?: string; origin?: string } = {}) =>
  new NextRequest(`http://localhost${path}`, {
    method: init.method ?? "GET",
    headers: {
      host: "localhost",
      ...(init.cookie ? { cookie: init.cookie } : {}),
      ...(init.origin ? { origin: init.origin } : {}),
    },
  });

describe("public allow-list", () => {
  it("lists storefront pages as public and account pages as private", () => {
    for (const path of ["/", "/shop", "/product/abc", "/blog", "/blog/abc", "/checkout", "/auth/login", "/admin/login"]) {
      expect(isPublicPage(path), path).toBe(true);
    }
    for (const path of ["/profile", "/dashboard", "/dashboard/orders", "/shopping", "/unknown"]) {
      expect(isPublicPage(path), path).toBe(false);
    }
  });

  it("matches public API endpoints per method", () => {
    expect(isPublicApi("GET", "/api/products")).toBe(true);
    expect(isPublicApi("GET", "/api/products/123")).toBe(true);
    expect(isPublicApi("POST", "/api/products")).toBe(false);
    expect(isPublicApi("POST", "/api/orders")).toBe(true);
    expect(isPublicApi("GET", "/api/orders")).toBe(false);
    expect(isPublicApi("GET", "/api/massage")).toBe(false);
    expect(isPublicApi("GET", "/api/reviews")).toBe(false);
    expect(isPublicApi("GET", "/api/images/products/x")).toBe(true);
    expect(isPublicApi("PATCH", "/api/orders/123")).toBe(false);
  });
});

describe("middleware", () => {
  it("returns 401 for private APIs without a token", async () => {
    expect((await middleware(req("/api/orders"))).status).toBe(401);
    expect((await middleware(req("/api/auth/logout-all", { method: "POST" }))).status).toBe(401);
  });

  it("lets public APIs through", async () => {
    expect((await middleware(req("/api/products"))).headers.get("x-middleware-next")).toBe("1");
  });

  it("redirects private pages to login, or to refresh when a refresh cookie exists", async () => {
    const noCookie = await middleware(req("/profile"));
    expect(noCookie.status).toBe(307);
    expect(noCookie.headers.get("location")).toBe("http://localhost/auth/login?redirect=%2Fprofile");

    const dashboard = await middleware(req("/dashboard/orders"));
    expect(dashboard.headers.get("location")).toContain("/admin/login?redirect=%2Fdashboard%2Forders");

    const withRefresh = await middleware(req("/profile", { cookie: "cm_rt=abc" }));
    expect(withRefresh.headers.get("location")).toBe("http://localhost/api/auth/refresh?redirect=%2Fprofile");
  });

  it("refreshes at most once in a row, then goes to login (no redirect loop)", async () => {
    // Just refreshed (cm_rf set) but the page is still refused: go to login.
    const again = await middleware(req("/dashboard", { cookie: "cm_rt=abc; cm_rf=1" }));
    expect(again.headers.get("location")).toBe("http://localhost/admin/login?redirect=%2Fdashboard");
    expect(again.headers.get("set-cookie")).toMatch(/cm_rf=;/);
  });

  it("explains a missing JWT_SECRET instead of redirecting", async () => {
    process.env.JWT_SECRET = "";
    const page = await middleware(req("/dashboard", { cookie: "cm_rt=abc" }));
    expect(page.status).toBe(503);
    expect(page.headers.get("location")).toBeNull();
    expect((await middleware(req("/api/orders"))).status).toBe(503);
    // Public pages keep working.
    expect((await middleware(req("/shop"))).headers.get("x-middleware-next")).toBe("1");
  });

  it("lets a valid access token through and rejects a forged one", async () => {
    const token = await signAccessToken({ userId: "1", email: "a@example.com", role: "customer", sessionId: "f" });
    expect((await middleware(req("/api/orders", { cookie: `cm_at=${token}` }))).headers.get("x-middleware-next")).toBe("1");
    expect((await middleware(req("/api/orders", { cookie: `cm_at=${token}x` }))).status).toBe(401);
  });

  it("blocks cross-site writes (CSRF)", async () => {
    const response = await middleware(req("/api/orders", { method: "POST", origin: "https://evil.example" }));
    expect(response.status).toBe(403);
  });
});
