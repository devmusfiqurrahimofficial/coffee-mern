/**
 * End-to-end security checks against a running server.
 *
 *   E2E_BASE_URL=http://localhost:3000 JWT_SECRET=<same as server> \
 *   E2E_ADMIN_EMAIL=<an email in the server's ADMIN_EMAILS> MONGODB_URI=... \
 *   npm run test:e2e
 *
 * Skipped unless E2E_BASE_URL is set. Every record it creates (one order,
 * refresh tokens, one contact message) is deleted at the end.
 */
import { readFileSync } from "fs";
import { MongoClient, ObjectId } from "mongodb";
import { SignJWT } from "jose";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { signAccessToken } from "@/lib/tokens";
import { hashToken, REUSE_GRACE_MS } from "@/services/refreshTokens";

const BASE = process.env.E2E_BASE_URL ?? "";
const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "qa-admin@test.invalid";
const RUN = Boolean(BASE && process.env.JWT_SECRET && process.env.MONGODB_URI);

const userA = { userId: new ObjectId().toHexString(), email: "qa-a@test.invalid", role: "customer" as const, emailVerified: true };
const userB = { userId: new ObjectId().toHexString(), email: "qa-b@test.invalid", role: "customer" as const, emailVerified: true };
const admin = { userId: new ObjectId().toHexString(), email: ADMIN_EMAIL, role: "admin" as const, emailVerified: true };

const token = (user: typeof userA | typeof admin) => signAccessToken({ ...user, sessionId: "e2e" });
const cookie = async (user: typeof userA | typeof admin) => `cm_at=${await token(user)}`;

const call = (path: string, init: RequestInit & { cookie?: string } = {}) =>
  fetch(BASE + path, {
    ...init,
    redirect: "manual",
    headers: {
      ...(init.body ? { "content-type": "application/json" } : {}),
      ...(init.cookie ? { cookie: init.cookie } : {}),
      ...(init.headers ?? {}),
    },
  });

let mongo: MongoClient;
let orderId = "";
let productId = "";
const createdMessageIds: string[] = [];

describe.skipIf(!RUN)("security (live server)", () => {
  beforeAll(async () => {
    mongo = await new MongoClient(process.env.MONGODB_URI!).connect();
    const products = await (await call("/api/products")).json();
    productId = products[0]._id;

    const order = await call("/api/orders", {
      method: "POST",
      cookie: await cookie(userA),
      body: JSON.stringify({
        items: [{ productId, quantity: 1 }],
        customer: { firstName: "QA", lastName: "Test", email: userA.email, phone: "0170000000" },
        address: { street: "1 Test Road", detailAddress: "", city: "Dhaka", state: "", zip: "1200", country: "Bangladesh" },
        deliveryMethod: "standard",
        payment: { method: "cod" },
      }),
    });
    expect(order.status).toBe(201);
    orderId = (await order.json())._id;
  });

  afterAll(async () => {
    const db = mongo.db(process.env.MONGODB_DB || "mydatabase");
    if (orderId) await db.collection("orders").deleteOne({ _id: new ObjectId(orderId) });
    await db.collection("refreshTokens").deleteMany({ userId: { $in: [userA.userId, userB.userId, admin.userId] } });
    for (const id of createdMessageIds) await db.collection("messages").deleteOne({ _id: new ObjectId(id) });
    await mongo.close();
  });

  describe("no token", () => {
    it.each(["/api/orders", "/api/massage", "/api/reviews", `/api/orders/${new ObjectId()}`])("GET %s -> 401", async (path) => {
      expect((await call(path)).status).toBe(401);
    });

    it.each(["/profile", "/dashboard", "/dashboard/orders"])("page %s -> redirect to login", async (path) => {
      const res = await call(path);
      expect(res.status).toBe(307);
      expect(res.headers.get("location")).toMatch(/\/(auth|admin)\/login\?redirect=/);
    });

    it("admin writes -> 401", async () => {
      expect((await call("/api/products", { method: "POST", body: "{}" })).status).toBe(401);
      expect((await call("/api/settings", { method: "PUT", body: "{}" })).status).toBe(401);
    });
  });

  describe("bad tokens", () => {
    const key = (secret: string) => new TextEncoder().encode(secret);
    const claims = { email: userA.email, role: "admin", ev: true, sid: "x" };

    it("expired token -> 401", async () => {
      const expired = await new SignJWT(claims)
        .setProtectedHeader({ alg: "HS256" })
        .setIssuer("coffee-mern")
        .setAudience("coffee-mern-web")
        .setSubject(userA.userId)
        .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
        .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
        .sign(key(process.env.JWT_SECRET!));
      expect((await call("/api/orders", { cookie: `cm_at=${expired}` })).status).toBe(401);
    });

    it("token signed with the wrong secret -> 401", async () => {
      const forged = await new SignJWT(claims)
        .setProtectedHeader({ alg: "HS256" })
        .setIssuer("coffee-mern")
        .setAudience("coffee-mern-web")
        .setSubject(userA.userId)
        .setIssuedAt()
        .setExpirationTime("10m")
        .sign(key("a-completely-different-secret-of-sufficient-length"));
      expect((await call("/api/orders", { cookie: `cm_at=${forged}` })).status).toBe(401);
    });

    it("tampered token (customer -> admin) -> 401", async () => {
      const [h, p, s] = (await token(userA)).split(".");
      const payload = JSON.parse(Buffer.from(p, "base64url").toString());
      const tampered = `${h}.${Buffer.from(JSON.stringify({ ...payload, role: "admin" })).toString("base64url")}.${s}`;
      expect((await call("/api/massage", { cookie: `cm_at=${tampered}` })).status).toBe(401);
    });

    it("alg:none token -> 401", async () => {
      const h = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
      const now = Math.floor(Date.now() / 1000);
      const p = Buffer.from(
        JSON.stringify({ ...claims, sub: userA.userId, iss: "coffee-mern", aud: "coffee-mern-web", iat: now, exp: now + 600 })
      ).toString("base64url");
      expect((await call("/api/massage", { cookie: `cm_at=${h}.${p}.` })).status).toBe(401);
    });
  });

  describe("ownership (IDOR) and roles", () => {
    it("owner can read their order", async () => {
      expect((await call(`/api/orders/${orderId}`, { cookie: await cookie(userA) })).status).toBe(200);
    });

    it("another user gets 404 for someone else's order", async () => {
      expect((await call(`/api/orders/${orderId}`, { cookie: await cookie(userB) })).status).toBe(404);
    });

    it("another user's order list does not include it", async () => {
      const list = await (await call("/api/orders", { cookie: await cookie(userB) })).json();
      expect(list.map((o: { _id: string }) => o._id)).not.toContain(orderId);
    });

    it("a customer cannot use admin routes (403)", async () => {
      const c = await cookie(userA);
      expect((await call("/api/massage", { cookie: c })).status).toBe(403);
      expect((await call("/api/reviews", { cookie: c })).status).toBe(403);
      expect((await call(`/api/orders/${orderId}`, { method: "PATCH", cookie: c, body: '{"status":"accepted"}' })).status).toBe(403);
      expect((await call("/api/products", { method: "POST", cookie: c, body: '{"name":"x","price":1}' })).status).toBe(403);
      expect((await call("/api/settings", { method: "PUT", cookie: c, body: '{"storeName":"x"}' })).status).toBe(403);
    });

    it("a customer sees 'Admin access only' instead of the dashboard", async () => {
      const html = await (await call("/dashboard", { cookie: await cookie(userA) })).text();
      expect(html).toContain("Admin access only");
    });

    it("an admin can read any order", async () => {
      expect((await call(`/api/orders/${orderId}`, { cookie: await cookie(admin) })).status).toBe(200);
    });
  });

  describe("injection and validation", () => {
    it("rejects NoSQL operators in JSON bodies", async () => {
      const res = await call("/api/auth/session", { method: "POST", body: JSON.stringify({ idToken: { $gt: "" } }) });
      expect(res.status).toBe(400);
      const review = await call("/api/reviews", { method: "POST", body: JSON.stringify({ productId: { $ne: null }, rating: 5 }) });
      expect(review.status).toBe(400);
    });

    it("rejects operator-like ids in the URL", async () => {
      expect((await call(`/api/orders/${encodeURIComponent('{"$gt":""}')}`, { cookie: await cookie(admin) })).status).toBe(400);
    });

    it("rejects unknown fields (mass assignment)", async () => {
      const res = await call(`/api/orders/${orderId}`, {
        method: "PATCH",
        cookie: await cookie(admin),
        body: JSON.stringify({ status: "pending", total: 0 }),
      });
      expect(res.status).toBe(400);
    });

    it("stores XSS payloads as plain text and returns JSON, not HTML", async () => {
      const xss = "<script>alert(1)</script><img src=x onerror=alert(1)>";
      const res = await call("/api/massage", {
        method: "POST",
        body: JSON.stringify({ name: xss.slice(0, 80), email: "qa-xss@test.invalid", message: xss }),
      });
      expect(res.status).toBe(201);
      expect(res.headers.get("content-type")).toContain("application/json");
      const saved = await res.json();
      createdMessageIds.push(saved._id);
      expect(saved.message).toBe(xss); // kept as text; React escapes it when shown
    });
  });

  describe("CSRF, headers, cookies", () => {
    it("blocks cross-site writes", async () => {
      const res = await call("/api/orders", { method: "POST", body: "{}", headers: { origin: "https://evil.example" } });
      expect(res.status).toBe(403);
    });

    it("sends all security headers and hides X-Powered-By", async () => {
      const res = await call("/");
      for (const name of [
        "content-security-policy",
        "strict-transport-security",
        "x-frame-options",
        "x-content-type-options",
        "referrer-policy",
        "permissions-policy",
      ]) {
        expect(res.headers.get(name), name).toBeTruthy();
      }
      expect(res.headers.get("x-powered-by")).toBeNull();
    });

    it("errors use one JSON shape and leak no stack traces", async () => {
      const res = await call("/api/orders", { method: "POST", body: "{not json" });
      const body = await res.json();
      expect(res.status).toBe(400);
      expect(Object.keys(body)).toEqual(["error"]);
      expect(JSON.stringify(body)).not.toMatch(/at \w+ \(|node_modules|\.ts:\d+/);
    });
  });

  describe("refresh tokens", () => {
    const seed = async (user: typeof userA, family: string) => {
      const value = `e2e-${new ObjectId().toHexString()}-${Math.random().toString(36).slice(2)}`;
      const now = new Date();
      await mongo
        .db(process.env.MONGODB_DB || "mydatabase")
        .collection("refreshTokens")
        .insertOne({
          tokenHash: hashToken(value),
          family,
          userId: user.userId,
          email: user.email,
          role: user.role,
          emailVerified: true,
          createdAt: now,
          expiresAt: new Date(now.getTime() + 7 * 86400_000),
          usedAt: null,
          revokedAt: null,
        });
      return value;
    };
    const refresh = (value: string) => call("/api/auth/refresh", { method: "POST", cookie: `cm_rt=${value}` });

    it("rotates the token and sets httpOnly, Secure, SameSite cookies", async () => {
      const res = await refresh(await seed(userA, `fam-${Date.now()}`));
      expect(res.status).toBe(200);
      const setCookie = res.headers.getSetCookie().join("\n");
      expect(setCookie).toMatch(/cm_at=[^;]+;.*HttpOnly/i);
      expect(setCookie).toMatch(/cm_rt=[^;]+;.*HttpOnly/i);
      expect(setCookie).toMatch(/Secure/i);
      expect(setCookie).toMatch(/SameSite=lax/i);
    });

    it(
      "reusing an old refresh token revokes the whole session",
      async () => {
        const first = await seed(userA, `fam-reuse-${Date.now()}`);
        const rotated = await refresh(first);
        const next = /cm_rt=([^;]+)/.exec(rotated.headers.getSetCookie().join("\n"))![1];

        await new Promise((r) => setTimeout(r, REUSE_GRACE_MS + 1500));
        expect((await refresh(first)).status).toBe(401); // replay detected
        expect((await refresh(next)).status).toBe(401); // the newer token is revoked too
      },
      REUSE_GRACE_MS + 15_000
    );

    it("log out of all devices revokes every refresh token of that user", async () => {
      const laptop = await seed(userB, `fam-l-${Date.now()}`);
      const phone = await seed(userB, `fam-p-${Date.now()}`);
      const res = await call("/api/auth/logout-all", { method: "POST", cookie: await cookie(userB) });
      expect(res.status).toBe(200);
      expect((await refresh(laptop)).status).toBe(401);
      expect((await refresh(phone)).status).toBe(401);
    });
  });

  describe("image uploads", () => {
    const upload = async (file: string) =>
      call("/api/products/image", {
        method: "POST",
        cookie: await cookie(admin),
        headers: { "content-type": "application/octet-stream" },
        body: readFileSync(file),
      });

    it("re-encodes uploads to a smaller WebP", async () => {
      const original = readFileSync("public/assets/image/hero-2.png");
      const res = await upload("public/assets/image/hero-2.png");
      expect(res.status).toBe(201);
      const { image } = await res.json();
      const id = image.split("/")[1];
      try {
        const served = await call(`/api/${image.replace(/^products/, "images/products")}`);
        expect(served.headers.get("content-type")).toBe("image/webp");
        expect((await served.arrayBuffer()).byteLength).toBeLessThan(original.length);
      } finally {
        await mongo.db(process.env.MONGODB_DB || "mydatabase").collection<{ _id: string }>("productImages").deleteOne({ _id: id });
      }
    });

    it("rejects files over 5 MB and non-images", async () => {
      expect((await upload("public/assets/image/coffee-cup.jpg")).status).toBe(413);
      const fake = await call("/api/products/image", {
        method: "POST",
        cookie: await cookie(admin),
        body: "<svg onload=alert(1)>",
        headers: { "content-type": "image/png" },
      });
      expect(fake.status).toBe(415);
    });

    it("customers cannot upload", async () => {
      const res = await call("/api/products/image", { method: "POST", cookie: await cookie(userA), body: "x" });
      expect(res.status).toBe(403);
    });
  });

  describe("rate limiting", () => {
    it("login is limited to 10 attempts per minute", async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 12; i++) {
        statuses.push((await call("/api/auth/session", { method: "POST", body: JSON.stringify({ idToken: "bad" }) })).status);
      }
      expect(statuses.slice(-1)[0]).toBe(429);
    });
  });
});
