import { NextResponse, type NextRequest } from "next/server";
import { ApiError, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rateLimit";
import { clearAuthCookies, REFRESH_COOKIE, requireJwtSecret, setAuthCookies } from "@/lib/session";
import { cookieOptions, REFRESH_ATTEMPT_COOKIE, REFRESH_ATTEMPT_SECONDS } from "@/lib/tokens";
import { rotateRefreshToken } from "@/services/refreshTokens";
import { safeRedirect } from "@/utils/safeRedirect";

async function rotate(request: NextRequest) {
  await enforceRateLimit(request, { key: "refresh", limit: 30, windowMs: 60_000 });
  requireJwtSecret();
  const token = request.cookies.get(REFRESH_COOKIE)?.value;
  if (!token || token.length > 128) return null;

  const result = await rotateRefreshToken(await getDb(), token);
  if (!result.ok) {
    if (result.reason === "reused") console.warn("Refresh token reuse detected; device session revoked.");
    return null;
  }
  return result.issued;
}

/** Called by the browser after a 401: swaps the refresh token for a new pair. */
export const POST = route(async (request) => {
  const issued = await rotate(request);
  if (!issued) {
    const response = NextResponse.json({ error: "Your session has ended. Please sign in again." }, { status: 401 });
    clearAuthCookies(response);
    return response;
  }
  const response = NextResponse.json({ user: { email: issued.user.email } });
  await setAuthCookies(response, issued);
  return response;
});

/**
 * Used by middleware when a page is opened with an expired access token:
 * refreshes, then sends the browser back to the page (or to login).
 */
export const GET = route(async (request) => {
  const target = safeRedirect(request.nextUrl.searchParams.get("redirect"), "/");
  if (target.startsWith("/api/")) throw new ApiError(400, "Invalid redirect");

  const issued = await rotate(request);
  if (!issued) {
    const loginPage = target.startsWith("/dashboard") ? "/admin/login" : "/auth/login";
    const response = NextResponse.redirect(new URL(`${loginPage}?redirect=${encodeURIComponent(target)}`, request.url));
    clearAuthCookies(response);
    return response;
  }
  const response = NextResponse.redirect(new URL(target, request.url));
  response.headers.set("Cache-Control", "no-store");
  await setAuthCookies(response, issued);
  // Lets middleware see that this browser has just refreshed (loop guard).
  response.cookies.set(REFRESH_ATTEMPT_COOKIE, "1", cookieOptions(REFRESH_ATTEMPT_SECONDS));
  return response;
});
