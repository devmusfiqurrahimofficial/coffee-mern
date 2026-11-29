import jwt from "jsonwebtoken";
import type { NextRequest, NextResponse } from "next/server";
import type { SessionUser, UserRole } from "@/types";
import { ApiError } from "./http";

export const SESSION_COOKIE = "cm_session";
const SESSION_TTL_SECONDS = 8 * 60 * 60;

function getSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be set and at least 32 characters long");
  }
  return secret;
}

/** Admins come only from the server-side ADMIN_EMAILS list. */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const admins = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.toLowerCase());
}

export function signSession(user: SessionUser): string {
  return jwt.sign(user, getSecret(), { algorithm: "HS256", expiresIn: SESSION_TTL_SECONDS });
}

export function verifySession(token: string | undefined): SessionUser | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, getSecret(), { algorithms: ["HS256"] });
    if (typeof payload !== "object" || typeof payload.email !== "string") return null;
    const role: UserRole = payload.role === "admin" ? "admin" : "customer";
    return { userId: String(payload.userId), email: payload.email, role, emailVerified: payload.emailVerified === true };
  } catch {
    return null;
  }
}

export function setSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearSessionCookie(response: NextResponse) {
  // Same flags as setSessionCookie, so the browser treats it as the same cookie.
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

/** The signed-in user, or null for guests and invalid/expired sessions. */
export function getSessionUser(request: NextRequest): SessionUser | null {
  return verifySession(request.cookies.get(SESSION_COOKIE)?.value);
}

export function requireUser(request: NextRequest): SessionUser {
  const user = getSessionUser(request);
  if (!user) throw new ApiError(401, "Please sign in to continue.");
  return user;
}

/**
 * Admin access needs both the signed admin role and the email still being in
 * ADMIN_EMAILS, so removing an email from the env revokes access immediately.
 */
export function isAdmin(user: SessionUser | null): boolean {
  return user?.role === "admin" && isAdminEmail(user.email);
}

export function requireAdmin(request: NextRequest): SessionUser {
  const user = requireUser(request);
  if (!isAdmin(user)) throw new ApiError(403, "Admin access required.");
  return user;
}
