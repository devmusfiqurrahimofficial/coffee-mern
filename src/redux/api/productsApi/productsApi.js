import { baseApi } from "../baseApi";

export const productApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    getProducts: build.query({
      query: () => "products",
      providesTags: (result) => [
        "Products",
        ...(result || []).map((product) => ({ type: "Products", id: product._id })),
      ],
    }),
    getProduct: build.query({
      query: (id) => `products/${id}`,
      providesTags: (result, error, id) => [{ type: "Products", id }],
    }),
    addProduct: build.mutation({
      query: (product) => ({ url: "products", method: "POST", body: product }),
      invalidatesTags: ["Products"],
    }),
    uploadProductImage: build.mutation({
      query: ({ file }) => ({
        url: "products/image",
        method: "POST",
        body: file,
        headers: { "Content-Type": file.type },
      }),
    }),
    updateProduct: build.mutation({
      query: ({ id, ...patch }) => ({ url: `products/${id}`, method: "PATCH", body: patch }),
      invalidatesTags: ["Products"],
    }),
    deleteProduct: build.mutation({
      query: (id) => ({ url: `products/${id}`, method: "DELETE" }),
      invalidatesTags: ["Products"],
    }),
  }),
});

export const {
  useGetProductsQuery,
  useGetProductQuery,
  useAddProductMutation,
  useUploadProductImageMutation,
  useUpdateProductMutation,
  useDeleteProductMutation,
} = productApi;
