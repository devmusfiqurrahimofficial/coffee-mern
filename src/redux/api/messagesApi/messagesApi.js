import { baseApi } from "../baseApi";

export const messagesApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    sendMessage: build.mutation({
      query: (message) => ({ url: "massage", method: "POST", body: message }),
    }),
    getMessages: build.query({
      query: () => "massage",
      providesTags: ["Messages"],
    }),
    replyToMessage: build.mutation({
      query: ({ id, reply }) => ({ url: `massage/${id}`, method: "PATCH", body: { reply } }),
      invalidatesTags: ["Messages"],
    }),
    deleteMessage: build.mutation({
      query: (id) => ({ url: `massage/${id}`, method: "DELETE" }),
      invalidatesTags: ["Messages"],
    }),
  }),
});

export const {
  useSendMessageMutation,
  useGetMessagesQuery,
  useReplyToMessageMutation,
  useDeleteMessageMutation,
} = messagesApi;
