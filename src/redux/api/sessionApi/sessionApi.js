import { baseApi } from "../baseApi";

export const sessionApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    // { user: { email, role } | null } for the current browser session
    getSession: build.query({
      query: () => "auth/session",
      providesTags: ["Session"],
    }),

    // Exchanges a Firebase ID token for an httpOnly session cookie
    createSession: build.mutation({
      query: (idToken) => ({ url: "auth/session", method: "POST", body: { idToken } }),
      invalidatesTags: ["Session"],
    }),

    // Logout on this device: revokes its refresh token
    endSession: build.mutation({
      query: () => ({ url: "auth/session", method: "DELETE" }),
    }),

    // Logout on every device where this account is signed in
    endAllSessions: build.mutation({
      query: () => ({ url: "auth/logout-all", method: "POST" }),
    }),
  }),
});

export const { useGetSessionQuery, useCreateSessionMutation, useEndSessionMutation, useEndAllSessionsMutation } =
  sessionApi;
