import type { NextRequest, NextResponse } from "next/server";
import type { SessionUser, UserRole } from "@/types";
import type { IssuedRefresh } from "@/services/refreshTokens";
import { ApiError } from "./http";
import {
  ACCESS_COOKIE,
  ACCESS_TTL_SECONDS,
  cookieOptions,
  hasUsableJwtSecret,
  LEGACY_SESSION_COOKIE,
  REFRESH_ATTEMPT_COOKIE,
  REFRESH_COOKIE,
  REFRESH_TTL_SECONDS,
  signAccessToken,
  verifyAccessToken,
} from "./tokens";

export { ACCESS_COOKIE, REFRESH_COOKIE } from "./tokens";

/** Admins come only from the server-side ADMIN_EMAILS list. */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const admins = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.toLowerCase());
}

/** Firebase UIDs from the server-side ADMIN_UIDS list. */
export function isAdminUid(uid: string | null | undefined): boolean {
  if (!uid) return false;
  return (process.env.ADMIN_UIDS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .includes(uid);
}

/**
 * Role given at sign-in. The email must be in ADMIN_EMAILS, and ownership
 * must be proven by one of: a verified email, a Firebase UID listed in
 * ADMIN_UIDS (Firebase signs the UID, so it cannot be faked), or an
 * earlier admin promotion.
 */
export function roleAtSignIn(
  identity: { email: string; uid: string; emailVerified: boolean },
  existingRole?: UserRole
): UserRole {
  if (!isAdminEmail(identity.email)) return "customer";
  const proven = identity.emailVerified || isAdminUid(identity.uid) || existingRole === "admin";
  return proven ? "admin" : "customer";
}

/** Verifies an access token and returns the user, or null. */
export async function verifySession(token: string | undefined): Promise<SessionUser | null> {
  const claims = await verifyAccessToken(token);
  if (!claims) return null;
  return { userId: claims.userId, email: claims.email, role: claims.role, emailVerified: claims.emailVerified };
}

/** Fails fast with 503 instead of an opaque 500 when JWT_SECRET is missing or too short. */
export function requireJwtSecret(): void {
  if (!hasUsableJwtSecret()) {
    console.error("JWT_SECRET is missing or shorter than 32 characters. Set it and restart the server.");
    throw new ApiError(
      503,
      "The server is not configured for sign-in (JWT_SECRET). Please contact the site owner."
    );
  }
}

/** Sets a fresh access token and the (rotated) refresh token. */
export async function setAuthCookies(response: NextResponse, issued: IssuedRefresh) {
  requireJwtSecret();
  const accessToken = await signAccessToken({ ...issued.user, sessionId: issued.family });
  response.cookies.set(ACCESS_COOKIE, accessToken, cookieOptions(ACCESS_TTL_SECONDS));
  response.cookies.set(REFRESH_COOKIE, issued.token, cookieOptions(REFRESH_TTL_SECONDS));
  response.cookies.set(LEGACY_SESSION_COOKIE, "", cookieOptions(0));
}

export function clearAuthCookies(response: NextResponse) {
  // Same flags as when they were set, so the browser treats them as the same cookies.
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_ATTEMPT_COOKIE, LEGACY_SESSION_COOKIE]) {
    response.cookies.set(name, "", cookieOptions(0));
  }
}

/** The signed-in user, or null for guests and invalid/expired access tokens. */
export function getSessionUser(request: NextRequest): Promise<SessionUser | null> {
  return verifySession(request.cookies.get(ACCESS_COOKIE)?.value);
}

export async function requireUser(request: NextRequest): Promise<SessionUser> {
  const user = await getSessionUser(request);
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

export async function requireAdmin(request: NextRequest): Promise<SessionUser> {
  const user = await requireUser(request);
  if (!isAdmin(user)) throw new ApiError(403, "Admin access required.");
  return user;
}
