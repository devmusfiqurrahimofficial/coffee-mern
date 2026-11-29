import { NextResponse, type NextRequest } from "next/server";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF guard for the cookie-authenticated API: browsers always send Origin
 * (and Sec-Fetch-Site) on cross-site writes, so any write coming from a
 * different site is refused. The session cookie is also SameSite=Lax.
 */
export function middleware(request: NextRequest) {
  if (SAFE_METHODS.has(request.method)) return NextResponse.next();

  const fetchSite = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  const crossSite =
    fetchSite === "cross-site" || (origin !== null && origin !== request.nextUrl.origin && !sameHost(origin, request));

  if (crossSite) {
    return NextResponse.json({ error: "Cross-site requests are not allowed." }, { status: 403 });
  }
  return NextResponse.next();
}

// Behind a proxy nextUrl.origin can differ in scheme/port, so compare hosts.
function sameHost(origin: string, request: NextRequest): boolean {
  try {
    return new URL(origin).host === (request.headers.get("x-forwarded-host") ?? request.headers.get("host"));
  } catch {
    return false;
  }
}

export const config = { matcher: "/api/:path*" };
