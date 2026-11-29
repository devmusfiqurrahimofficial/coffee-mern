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

    endSession: build.mutation({
      query: () => ({ url: "auth/session", method: "DELETE" }),
    }),
  }),
});

export const { useGetSessionQuery, useCreateSessionMutation, useEndSessionMutation } = sessionApi;
