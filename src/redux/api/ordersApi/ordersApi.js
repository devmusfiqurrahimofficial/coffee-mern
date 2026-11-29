import { baseApi } from "../baseApi";

export const ordersApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    placeOrder: build.mutation({
      query: (order) => ({ url: "orders", method: "POST", body: order }),
      invalidatesTags: [{ type: "Orders", id: "all" }],
    }),
    getOrder: build.query({
      query: (id) => `orders/${id}`,
      providesTags: (result, error, id) => [{ type: "Orders", id }],
    }),
    getOrders: build.query({
      query: ({ status, email } = {}) => {
        const params = new URLSearchParams();
        if (status) params.set("status", status);
        if (email) params.set("email", email);
        const query = params.toString();
        return query ? `orders?${query}` : "orders";
      },
      providesTags: (result) => [
        { type: "Orders", id: "all" },
        ...(result || []).map((order) => ({ type: "Orders", id: order._id })),
      ],
    }),
    updateOrderStatus: build.mutation({
      query: ({ id, status }) => ({ url: `orders/${id}`, method: "PATCH", body: { status } }),
      invalidatesTags: (result, error, { id }) => [{ type: "Orders", id: "all" }, { type: "Orders", id }],
    }),
  }),
});

export const { usePlaceOrderMutation, useGetOrderQuery, useGetOrdersQuery, useUpdateOrderStatusMutation } = ordersApi;
