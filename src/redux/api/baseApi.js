import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

// Same-origin requests carry the httpOnly session cookie automatically,
// so no token handling is needed here.
const rawBaseQuery = fetchBaseQuery({ baseUrl: "/api/" });

const LOGIN_PAGES = ["/auth/login", "/auth/register", "/admin/login"];

/** Sends the user to the right login page when their session has expired. */
const baseQuery = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);

  if (result.error?.status === 401 && typeof window !== "undefined") {
    const { pathname, search } = window.location;
    if (!LOGIN_PAGES.includes(pathname)) {
      const loginPage = pathname.startsWith("/dashboard") ? "/admin/login" : "/auth/login";
      window.location.href = `${loginPage}?redirect=${encodeURIComponent(pathname + search)}`;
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
