import { configureStore } from "@reduxjs/toolkit";
import { baseApi } from "./api/baseApi";
import cartReducer from "./features/cartSlice/cartSlice";
import wishlistReducer from "./features/wishlistSlice/wishlistSlice";

/**
 * One store per request on the server and one per tab in the browser.
 * A shared module-level store would leak data between visitors during
 * server rendering.
 */
export const makeStore = () =>
  configureStore({
    reducer: {
      cart: cartReducer,
      wishlist: wishlistReducer,
      [baseApi.reducerPath]: baseApi.reducer,
    },
    middleware: (getDefaultMiddleware) => getDefaultMiddleware().concat(baseApi.middleware),
  });
