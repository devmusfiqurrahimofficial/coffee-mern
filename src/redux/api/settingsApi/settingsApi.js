import { baseApi } from "../baseApi";

export const settingsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getSettings: build.query({
      query: () => "settings",
      providesTags: ["Settings"],
    }),
    updateSettings: build.mutation({
      query: (settings) => ({ url: "settings", method: "PUT", body: settings }),
      invalidatesTags: ["Settings"],
    }),
  }),
});

export const { useGetSettingsQuery, useUpdateSettingsMutation } = settingsApi;
