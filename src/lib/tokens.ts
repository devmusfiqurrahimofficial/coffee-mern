// Access tokens and cookie settings. This file must stay Edge-safe (no
// MongoDB, no Node-only modules) because middleware.ts imports it.
import { jwtVerify, SignJWT } from "jose";
import type { SessionUser, UserRole } from "@/types";

export const ACCESS_COOKIE = "cm_at";
export const REFRESH_COOKIE = "cm_rt";
/** Cookie name used before access/refresh tokens existed. Cleared on sight. */
export const LEGACY_SESSION_COOKIE = "cm_session";
/** Short-lived marker set when a page triggers a refresh, so it happens at most once in a row. */
export const REFRESH_ATTEMPT_COOKIE = "cm_rf";
export const REFRESH_ATTEMPT_SECONDS = 30;

export const ACCESS_TTL_SECONDS = 15 * 60;
export const REFRESH_TTL_SECONDS = 7 * 24 * 60 * 60;

const ISSUER = "coffee-mern";
const AUDIENCE = "coffee-mern-web";
const ALGORITHM = "HS256";

export interface AccessClaims extends SessionUser {
  /** Refresh-token family (one per signed-in device). */
  sessionId: string;
}

export function hasUsableJwtSecret(): boolean {
  return (process.env.JWT_SECRET?.length ?? 0) >= 32;
}

function getKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be set and at least 32 characters long");
  }
  return new TextEncoder().encode(secret);
}

export async function signAccessToken(claims: AccessClaims): Promise<string> {
  return new SignJWT({ email: claims.email, role: claims.role, ev: claims.emailVerified === true, sid: claims.sessionId })
    .setProtectedHeader({ alg: ALGORITHM, typ: "JWT" })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(claims.userId)
    .setIssuedAt()
    .setExpirationTime(`${ACCESS_TTL_SECONDS}s`)
    .sign(getKey());
}

/** The claims of a valid access token, or null if it is missing, expired, forged or malformed. */
export async function verifyAccessToken(token: string | undefined): Promise<AccessClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getKey(), {
      algorithms: [ALGORITHM],
      issuer: ISSUER,
      audience: AUDIENCE,
      requiredClaims: ["sub", "exp", "iat"],
    });
    if (typeof payload.email !== "string" || typeof payload.sid !== "string" || !payload.sub) return null;
    const role: UserRole = payload.role === "admin" ? "admin" : "customer";
    return {
      userId: payload.sub,
      email: payload.email,
      role,
      emailVerified: payload.ev === true,
      sessionId: payload.sid,
    };
  } catch {
    return null;
  }
}

/** Shared cookie flags: never readable by JavaScript, HTTPS-only in production. */
export function cookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}
