import { NextResponse } from "next/server";
import type { UserRole } from "@/types";
import { verifyFirebaseIdToken } from "@/lib/firebaseToken";
import { ApiError, readJson, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rateLimit";
import {
  clearSessionCookie,
  getSessionUser,
  isAdmin,
  isAdminEmail,
  setSessionCookie,
  signSession,
} from "@/lib/session";
import { sessionSchema } from "@/lib/validations";

interface UserDoc {
  uid: string;
  email: string;
  firebaseUid: string;
  role: UserRole;
  createdAt: Date;
  lastLoginAt: Date;
}

/** Exchanges a Firebase ID token for an httpOnly session cookie. */
export const POST = route(async (request) => {
  await enforceRateLimit(request, { key: "session", limit: 10, windowMs: 60_000 });
  const { idToken } = await readJson(request, sessionSchema);

  const identity = await verifyFirebaseIdToken(idToken).catch((error: unknown) => {
    console.error("Firebase token verification unavailable:", error);
    throw new ApiError(503, "Sign-in is temporarily unavailable. Please try again.");
  });
  if (!identity) throw new ApiError(401, "Invalid Firebase credentials");

  const db = await getDb();
  const users = db.collection<UserDoc>("user");
  const existing = await users.findOne({ uid: identity.email });

  // A listed email becomes admin only once its ownership is proven by a
  // verified email; admins promoted earlier keep access while still listed.
  const role: UserRole =
    isAdminEmail(identity.email) && (identity.emailVerified || existing?.role === "admin") ? "admin" : "customer";

  const now = new Date();
  await users.updateOne(
    { uid: identity.email },
    {
      $set: { email: identity.email, firebaseUid: identity.uid, role, lastLoginAt: now },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true }
  );
  const user = await users.findOne({ uid: identity.email }, { projection: { _id: 1 } });
  if (!user) throw new Error("User upsert did not persist");

  const sessionUser = { userId: String(user._id), email: identity.email, role, emailVerified: identity.emailVerified };
  const response = NextResponse.json({ user: { email: sessionUser.email, role } });
  setSessionCookie(response, signSession(sessionUser));
  return response;
});

export const GET = route(async (request) => {
  const user = getSessionUser(request);
  const body = user ? { user: { email: user.email, role: isAdmin(user) ? "admin" : "customer" } } : { user: null };
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } });
});

export const DELETE = route(async () => {
  const response = NextResponse.json({ success: true });
  clearSessionCookie(response);
  return response;
});
