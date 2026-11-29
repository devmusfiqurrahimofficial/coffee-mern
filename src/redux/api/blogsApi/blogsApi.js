import { baseApi } from "../baseApi";

const invalidatesBlogLists = [
  { type: "Blogs", id: "LIST" },
  { type: "Blogs", id: "FEATURED" },
];

export const blogsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getBlogs: build.query({
      query: ({ all = false, page = 1, limit = 6 } = {}) =>
        all ? "blogs?all=true" : `blogs?page=${page}&limit=${limit}`,
      providesTags: (result) => [
        { type: "Blogs", id: "LIST" },
        ...(result?.blogs || []).map((blog) => ({ type: "Blogs", id: blog._id })),
      ],
    }),
    getBlog: build.query({
      query: (id) => `blogs/${id}`,
      providesTags: (result, error, id) => [{ type: "Blogs", id }],
    }),
    getFeaturedBlogs: build.query({
      query: ({ limit = 3, excludeId } = {}) => {
        const params = new URLSearchParams({ limit: String(limit) });
        if (excludeId) params.set("excludeId", excludeId);
        return `blogs/featured?${params}`;
      },
      providesTags: [{ type: "Blogs", id: "FEATURED" }],
    }),
    uploadBlogCover: build.mutation({
      query: ({ file }) => ({
        url: "blogs/cover",
        method: "POST",
        body: file,
        headers: { "Content-Type": file.type },
      }),
    }),
    addBlog: build.mutation({
      query: ({ blog }) => ({ url: "blogs", method: "POST", body: blog }),
      invalidatesTags: invalidatesBlogLists,
    }),
    updateBlog: build.mutation({
      query: ({ id, ...patch }) => ({ url: `blogs/${id}`, method: "PATCH", body: patch }),
      invalidatesTags: (result, error, { id }) => [...invalidatesBlogLists, { type: "Blogs", id }],
    }),
    deleteBlog: build.mutation({
      query: (id) => ({ url: `blogs/${id}`, method: "DELETE" }),
      invalidatesTags: invalidatesBlogLists,
    }),
  }),
});

export const {
  useGetBlogsQuery,
  useGetBlogQuery,
  useGetFeaturedBlogsQuery,
  useUploadBlogCoverMutation,
  useAddBlogMutation,
  useUpdateBlogMutation,
  useDeleteBlogMutation,
} = blogsApi;
