import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/http";
import { requireAdmin, requireUser, SESSION_COOKIE, signSession, verifySession } from "@/lib/session";

const requestWith = (token?: string) =>
  new NextRequest("http://localhost/api/orders", {
    headers: token ? { cookie: `${SESSION_COOKIE}=${token}` } : {},
  });

const statusOf = (fn: () => unknown) => {
  try {
    fn();
    return 200;
  } catch (error) {
    return error instanceof ApiError ? error.status : 500;
  }
};

beforeEach(() => {
  process.env.JWT_SECRET = "test-secret-that-is-definitely-longer-than-32-chars";
  process.env.ADMIN_EMAILS = "owner@example.com";
});

describe("session cookies", () => {
  it("round-trips a signed session", () => {
    const token = signSession({ userId: "1", email: "owner@example.com", role: "admin" });
    expect(verifySession(token)).toEqual({ userId: "1", email: "owner@example.com", role: "admin", emailVerified: false });

    const verified = signSession({ userId: "1", email: "owner@example.com", role: "admin", emailVerified: true });
    expect(verifySession(verified)?.emailVerified).toBe(true);
  });

  it("rejects tampered tokens and tokens signed with another secret", () => {
    const token = signSession({ userId: "1", email: "a@example.com", role: "customer" });
    const [header, , signature] = token.split(".");
    const forgedPayload = Buffer.from(
      JSON.stringify({ userId: "1", email: "a@example.com", role: "admin" })
    ).toString("base64url");
    expect(verifySession(`${header}.${forgedPayload}.${signature}`)).toBeNull();

    process.env.JWT_SECRET = "another-secret-that-is-also-longer-than-32-chars";
    expect(verifySession(token)).toBeNull();
  });

  it("requires a session for user routes", () => {
    expect(statusOf(() => requireUser(requestWith()))).toBe(401);
    const token = signSession({ userId: "1", email: "a@example.com", role: "customer" });
    expect(statusOf(() => requireUser(requestWith(token)))).toBe(200);
  });

  it("allows admins only while their email is still in ADMIN_EMAILS", () => {
    const customer = signSession({ userId: "1", email: "a@example.com", role: "customer" });
    const admin = signSession({ userId: "2", email: "owner@example.com", role: "admin" });
    expect(statusOf(() => requireAdmin(requestWith(customer)))).toBe(403);
    expect(statusOf(() => requireAdmin(requestWith(admin)))).toBe(200);

    process.env.ADMIN_EMAILS = "";
    expect(statusOf(() => requireAdmin(requestWith(admin)))).toBe(403);
  });
});
