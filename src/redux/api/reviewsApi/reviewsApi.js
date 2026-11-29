import { baseApi } from "../baseApi";

export const reviewsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getAllReviews: build.query({
      query: () => "reviews",
      providesTags: ["Reviews"],
    }),
    getReviews: build.query({
      query: (productId) => `reviews/${productId}`,
      providesTags: (result, error, productId) => [{ type: "Reviews", id: productId }],
    }),
    addReview: build.mutation({
      query: (review) => ({ url: "reviews", method: "POST", body: review }),
      invalidatesTags: (result, error, review) => [{ type: "Reviews", id: review?.productId }, "Reviews", "Products"],
    }),
    addReviewReply: build.mutation({
      query: ({ reviewId, text }) => ({ url: `reviews/${reviewId}/reply`, method: "POST", body: { text } }),
      invalidatesTags: ["Reviews"],
    }),
    deleteReview: build.mutation({
      query: (id) => ({ url: `reviews/${id}`, method: "DELETE" }),
      invalidatesTags: ["Reviews", "Products"],
    }),
  }),
});

export const {
  useGetAllReviewsQuery,
  useGetReviewsQuery,
  useAddReviewMutation,
  useAddReviewReplyMutation,
  useDeleteReviewMutation,
} = reviewsApi;
