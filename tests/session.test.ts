import { SignJWT } from "jose";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/http";
import { ACCESS_COOKIE, requireAdmin, requireUser, verifySession } from "@/lib/session";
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
