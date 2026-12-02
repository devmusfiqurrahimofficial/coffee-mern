import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { clearAuthCookies, requireUser } from "@/lib/session";
import { revokeAllForUser } from "@/services/refreshTokens";

/**
 * "Log out of all devices": revokes every refresh token of this user. Other
 * devices lose access when their current access token expires (≤ 15 min).
 */
export const POST = route(async (request) => {
  const user = await requireUser(request);
  const revoked = await revokeAllForUser(await getDb(), user.userId);

  const response = NextResponse.json({ success: true, revokedSessions: revoked });
  clearAuthCookies(response);
  return response;
});
