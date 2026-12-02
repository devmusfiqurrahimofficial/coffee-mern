import { SignJWT } from "jose";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { POST as refreshPost } from "@/app/api/auth/refresh/route";
import { POST as sessionPost } from "@/app/api/auth/session/route";
import { ApiError } from "@/lib/http";
import { ACCESS_COOKIE, requireAdmin, requireJwtSecret, requireUser, roleAtSignIn, verifySession } from "@/lib/session";
import { signAccessToken } from "@/lib/tokens";
import type { SessionUser } from "@/types";

const SECRET = "test-secret-that-is-definitely-longer-than-32-chars";

const requestWith = (token?: string) =>
  new NextRequest("http://localhost/api/orders", {
    headers: token ? { cookie: `${ACCESS_COOKIE}=${token}` } : {},
  });

const statusOf = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
    return 200;
  } catch (error) {
    return error instanceof ApiError ? error.status : 500;
  }
};

const sign = (user: SessionUser) => signAccessToken({ ...user, sessionId: "family-1" });

beforeEach(() => {
  process.env.JWT_SECRET = SECRET;
  process.env.ADMIN_EMAILS = "owner@example.com";
});

describe("access tokens", () => {
  it("round-trips a signed token", async () => {
    const token = await sign({ userId: "1", email: "owner@example.com", role: "admin" });
    expect(await verifySession(token)).toEqual({ userId: "1", email: "owner@example.com", role: "admin", emailVerified: false });

    const verified = await sign({ userId: "1", email: "owner@example.com", role: "admin", emailVerified: true });
    expect((await verifySession(verified))?.emailVerified).toBe(true);
  });

  it("sets issuer, audience and a 15-minute expiry", async () => {
    const token = await sign({ userId: "1", email: "a@example.com", role: "customer" });
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
    expect(payload.iss).toBe("coffee-mern");
    expect(payload.aud).toBe("coffee-mern-web");
    expect(payload.exp - payload.iat).toBe(15 * 60);
  });

  it("rejects tampered tokens and tokens signed with another secret", async () => {
    const token = await sign({ userId: "1", email: "a@example.com", role: "customer" });
    const [header, payload, signature] = token.split(".");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
    const forged = Buffer.from(JSON.stringify({ ...claims, role: "admin" })).toString("base64url");
    expect(await verifySession(`${header}.${forged}.${signature}`)).toBeNull();

    process.env.JWT_SECRET = "another-secret-that-is-also-longer-than-32-chars";
    expect(await verifySession(token)).toBeNull();
  });

  it("rejects expired tokens, alg:none and tokens for another audience", async () => {
    const key = new TextEncoder().encode(SECRET);
    const base = { email: "a@example.com", role: "customer", sid: "f" };
    const expired = await new SignJWT(base)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("coffee-mern")
      .setAudience("coffee-mern-web")
      .setSubject("1")
      .setIssuedAt(Math.floor(Date.now() / 1000) - 3600)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(key);
    expect(await verifySession(expired)).toBeNull();

    const otherAudience = await new SignJWT(base)
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer("coffee-mern")
      .setAudience("someone-else")
      .setSubject("1")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(key);
    expect(await verifySession(otherAudience)).toBeNull();

    const none = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(
      JSON.stringify({ ...base, role: "admin", sub: "1", iss: "coffee-mern", aud: "coffee-mern-web", iat: 1, exp: 9e9 })
    ).toString("base64url");
    expect(await verifySession(`${none}.${body}.`)).toBeNull();
  });

  it("refuses to sign with a short secret", async () => {
    process.env.JWT_SECRET = "short";
    await expect(sign({ userId: "1", email: "a@example.com", role: "customer" })).rejects.toThrow();
  });

  it("requires a token for user routes", async () => {
    expect(await statusOf(() => requireUser(requestWith()))).toBe(401);
    const token = await sign({ userId: "1", email: "a@example.com", role: "customer" });
    expect(await statusOf(() => requireUser(requestWith(token)))).toBe(200);
  });

  it("allows admins only while their email is still in ADMIN_EMAILS", async () => {
    const customer = await sign({ userId: "1", email: "a@example.com", role: "customer" });
    const admin = await sign({ userId: "2", email: "owner@example.com", role: "admin" });
    expect(await statusOf(() => requireAdmin(requestWith(customer)))).toBe(403);
    expect(await statusOf(() => requireAdmin(requestWith(admin)))).toBe(200);

    process.env.ADMIN_EMAILS = "";
    expect(await statusOf(() => requireAdmin(requestWith(admin)))).toBe(403);
  });
});

describe("role at sign-in", () => {
  const owner = { email: "owner@example.com", uid: "uid-owner", emailVerified: false };

  it("needs the email in ADMIN_EMAILS", () => {
    process.env.ADMIN_UIDS = "uid-owner";
    expect(roleAtSignIn({ ...owner, email: "someone@example.com", emailVerified: true })).toBe("customer");
  });

  it("accepts a verified email, a listed UID, or an earlier admin promotion", () => {
    process.env.ADMIN_UIDS = "";
    expect(roleAtSignIn(owner)).toBe("customer");
    expect(roleAtSignIn({ ...owner, emailVerified: true })).toBe("admin");
    expect(roleAtSignIn(owner, "admin")).toBe("admin");

    process.env.ADMIN_UIDS = " other-uid , uid-owner ";
    expect(roleAtSignIn(owner)).toBe("admin");
  });

  it("does not trust a UID on a different email", () => {
    process.env.ADMIN_UIDS = "uid-owner";
    expect(roleAtSignIn({ ...owner, email: "attacker@example.com" })).toBe("customer");
  });
});

describe("missing or short JWT_SECRET in auth routes", () => {
  it("fails fast with 503 instead of 500 on session and refresh routes", async () => {
    process.env.JWT_SECRET = "";
    expect(() => requireJwtSecret()).toThrow(ApiError);

    const sessionReq = new NextRequest("http://localhost/api/auth/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ idToken: "dummy-token" }),
    });
    const sessionRes = await sessionPost(sessionReq, { params: Promise.resolve({}) });
    expect(sessionRes.status).toBe(503);
    expect(await sessionRes.json()).toEqual({
      error: "The server is not configured for sign-in (JWT_SECRET). Please contact the site owner.",
    });

    process.env.JWT_SECRET = "too-short";
    const refreshReq = new NextRequest("http://localhost/api/auth/refresh", { method: "POST" });
    const refreshRes = await refreshPost(refreshReq, { params: Promise.resolve({}) });
    expect(refreshRes.status).toBe(503);
    expect(await refreshRes.json()).toEqual({
      error: "The server is not configured for sign-in (JWT_SECRET). Please contact the site owner.",
    });
  });
});
