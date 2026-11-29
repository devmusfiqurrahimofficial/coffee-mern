import { baseApi } from "../baseApi";

export const contentApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getContent: build.query({
      query: () => "content",
      providesTags: ["Content"],
    }),
    updateContentPage: build.mutation({
      query: ({ page, sections }) => ({ url: `content/${page}`, method: "PUT", body: { sections } }),
      invalidatesTags: ["Content"],
    }),
    uploadContentImage: build.mutation({
      query: ({ file }) => ({
        url: "content/image",
        method: "POST",
        body: file,
        headers: { "Content-Type": file.type },
      }),
    }),
  }),
});

export const { useGetContentQuery, useUpdateContentPageMutation, useUploadContentImageMutation } = contentApi;
