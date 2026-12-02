import { NextResponse } from "next/server";
import type { UserRole } from "@/types";
import { verifyFirebaseIdToken } from "@/lib/firebaseToken";
import { ApiError, readJson, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rateLimit";
import {
  clearAuthCookies,
  getSessionUser,
  isAdmin,
  isAdminEmail,
  REFRESH_COOKIE,
  setAuthCookies,
} from "@/lib/session";
import { sessionSchema } from "@/lib/validations";
import { issueRefreshToken, revokeByToken } from "@/services/refreshTokens";

interface UserDoc {
  uid: string;
  email: string;
  firebaseUid: string;
  role: UserRole;
  createdAt: Date;
  lastLoginAt: Date;
}

/**
 * Sign-in: exchanges a fresh Firebase ID token for a 15-minute access token
 * and a 7-day refresh token, both in httpOnly cookies.
 */
export const POST = route(async (request) => {
  await enforceRateLimit(request, { key: "session", limit: 10, windowMs: 60_000 });
  const { idToken } = await readJson(request, sessionSchema);

  const identity = await verifyFirebaseIdToken(idToken).catch((error: unknown) => {
    console.error("Firebase token verification unavailable:", error);
    throw new ApiError(503, "Sign-in is temporarily unavailable. Please try again.");
  });
  if (!identity) throw new ApiError(401, "Invalid or expired sign-in. Please sign in again.");

  const db = await getDb();
  const users = db.collection<UserDoc>("user");
  const existing = await users.findOne({ uid: identity.email });

  // A listed email becomes admin only once its ownership is proven by a
  // verified email; admins promoted earlier keep access while still listed.
  const role: UserRole =
    isAdminEmail(identity.email) && (identity.emailVerified || existing?.role === "admin") ? "admin" : "customer";

  const now = new Date();
  const user = await users.findOneAndUpdate(
    { uid: identity.email },
    {
      $set: { email: identity.email, firebaseUid: identity.uid, role, lastLoginAt: now },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true, returnDocument: "after", projection: { _id: 1 } }
  );
  if (!user) throw new Error("User upsert did not persist");

  // Signing in again on this browser ends its previous device session.
  const previous = request.cookies.get(REFRESH_COOKIE)?.value;
  if (previous) await revokeByToken(db, previous, now);

  const issued = await issueRefreshToken(
    db,
    { userId: String(user._id), email: identity.email, role, emailVerified: identity.emailVerified },
    now
  );
  const response = NextResponse.json({ user: { email: identity.email, role } });
  await setAuthCookies(response, issued);
  return response;
});

export const GET = route(async (request) => {
  const user = await getSessionUser(request);
  const body = user ? { user: { email: user.email, role: isAdmin(user) ? "admin" : "customer" } } : { user: null };
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
});

/** Logout: revokes this device's refresh token and clears the cookies. */
export const DELETE = route(async (request) => {
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) await revokeByToken(await getDb(), refreshToken);

  const response = NextResponse.json({ success: true });
  clearAuthCookies(response);
  return response;
});
