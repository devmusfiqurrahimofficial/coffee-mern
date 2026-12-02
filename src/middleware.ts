import { NextResponse, type NextRequest } from "next/server";
import { ACCESS_COOKIE, REFRESH_ATTEMPT_COOKIE, REFRESH_COOKIE, verifyAccessToken } from "@/lib/tokens";

/**
 * Layer 1 of 3 (the route handlers and data-ownership checks are layers 2
 * and 3). Everything is private unless it is on the public lists below.
 *  - CSRF: cross-site writes to the API are refused.
 *  - Private pages without a valid access token: refresh it, or go to login.
 *  - Private APIs without a valid access token: 401 (the browser refreshes and retries).
 */

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/** Pages anyone may open. Exact paths, or a prefix ending in "/". */
const PUBLIC_PAGES = ["/", "/shop", "/about", "/contact", "/blog", "/blog/", "/product/", "/checkout", "/auth/", "/admin/login", "/images/"];

/** Public API endpoints per method. `:id` matches one path segment. */
const PUBLIC_API: Record<string, string[]> = {
  GET: [
    "/api/products",
    "/api/products/:id",
    "/api/blogs",
    "/api/blogs/featured",
    "/api/blogs/:id",
    "/api/content",
    "/api/settings",
    "/api/reviews/:id",
    "/api/images/:id/:id",
    "/api/health",
    "/api/auth/session",
    "/api/auth/refresh",
  ],
  POST: ["/api/auth/session", "/api/auth/refresh", "/api/orders", "/api/reviews", "/api/massage"],
  DELETE: ["/api/auth/session"],
};

function matchesPattern(pattern: string, path: string): boolean {
  const a = pattern.split("/");
  const b = path.split("/");
  return a.length === b.length && a.every((part, i) => part === ":id" ? b[i].length > 0 : part === b[i]);
}

export function isPublicPage(path: string): boolean {
  return PUBLIC_PAGES.some((entry) => (entry.endsWith("/") && entry !== "/" ? path.startsWith(entry) : path === entry));
}

export function isPublicApi(method: string, path: string): boolean {
  const normalized = path.length > 1 ? path.replace(/\/+$/, "") : path;
  const list = PUBLIC_API[method === "HEAD" ? "GET" : method] ?? [];
  return list.some((pattern) => matchesPattern(pattern, normalized));
}

function isCrossSite(request: NextRequest): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  const origin = request.headers.get("origin");
  if (fetchSite === "cross-site") return true;
  if (origin === null || origin === request.nextUrl.origin) return false;
  // Behind a proxy nextUrl.origin can differ in scheme/port, so compare hosts.
  try {
    return new URL(origin).host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host"));
  } catch {
    return true;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");

  if (isApi && !SAFE_METHODS.has(request.method) && isCrossSite(request)) {
    return NextResponse.json({ error: "Cross-site requests are not allowed." }, { status: 403 });
  }
  if (request.method === "OPTIONS") return NextResponse.next();

  if (isApi ? isPublicApi(request.method, pathname) : isPublicPage(pathname)) return NextResponse.next();

  // Without a usable secret no token can ever be valid: say so clearly
  // instead of sending the browser round in refresh/login circles.
  if (!hasUsableSecret()) {
    console.error("JWT_SECRET is missing or shorter than 32 characters. Set it and restart the server.");
    const error = "The server is not configured for sign-in (JWT_SECRET). Please contact the site owner.";
    return isApi
      ? NextResponse.json({ error }, { status: 503 })
      : new NextResponse(error, { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  const user = await verifyAccessToken(request.cookies.get(ACCESS_COOKIE)?.value);
  if (user) return NextResponse.next();

  if (isApi) {
    return NextResponse.json({ error: "Please sign in to continue." }, { status: 401 });
  }

  // Refresh at most once: if the page is still refused right after a
  // refresh (REFRESH_ATTEMPT_COOKIE is set), go to the login page instead.
  const target = pathname + search;
  const canRefresh = request.cookies.has(REFRESH_COOKIE) && !request.cookies.has(REFRESH_ATTEMPT_COOKIE);
  const destination = canRefresh
    ? `/api/auth/refresh?redirect=${encodeURIComponent(target)}`
    : `${pathname.startsWith("/dashboard") ? "/admin/login" : "/auth/login"}?redirect=${encodeURIComponent(target)}`;
  const response = NextResponse.redirect(new URL(destination, request.url));
  if (!canRefresh) response.cookies.delete(REFRESH_ATTEMPT_COOKIE);
  return response;
}

function hasUsableSecret(): boolean {
  return (process.env.JWT_SECRET?.length ?? 0) >= 32;
}

export const config = {
  // Everything except Next's static files and files with an extension (robots.txt, images in /public).
  matcher: ["/((?!_next/static|_next/image|.*\\.[A-Za-z0-9]+$).*)"],
};
