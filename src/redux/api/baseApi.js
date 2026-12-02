import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

// Same-origin requests carry the httpOnly auth cookies automatically,
// so no token handling is needed here.
const rawBaseQuery = fetchBaseQuery({ baseUrl: "/api/" });

const LOGIN_PAGES = ["/auth/login", "/auth/register", "/admin/login"];
const NO_RETRY = ["auth/session", "auth/refresh"];

// One refresh at a time: parallel 401s all wait for the same request,
// so the refresh token is only rotated once.
let refreshing = null;
const refreshSession = () => {
  refreshing ??= fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
};

const urlOf = (args) => (typeof args === "string" ? args : args.url);

/**
 * The access token lives 15 minutes. On a 401 the browser swaps its refresh
 * token for a new pair and retries once; if that fails, it goes to login.
 */
const baseQuery = async (args, api, extraOptions) => {
  let result = await rawBaseQuery(args, api, extraOptions);

  if (result.error?.status === 401 && !NO_RETRY.includes(urlOf(args)) && typeof window !== "undefined") {
    if (await refreshSession()) {
      result = await rawBaseQuery(args, api, extraOptions);
    }
    if (result.error?.status === 401) {
      const { pathname, search } = window.location;
      if (!LOGIN_PAGES.includes(pathname)) {
        const loginPage = pathname.startsWith("/dashboard") ? "/admin/login" : "/auth/login";
        window.location.href = `${loginPage}?redirect=${encodeURIComponent(pathname + search)}`;
      }
    }
  }
  return result;
};

export const baseApi = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Products", "Reviews", "Blogs", "Orders", "Settings", "Content", "Messages", "Session"],
  endpoints: () => ({}),
});
