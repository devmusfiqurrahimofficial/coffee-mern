import { createSlice } from "@reduxjs/toolkit";

const WISHLIST_KEY = "wishlist";

/** Reads the saved wishlist. Call after mount only (the server has no localStorage). */
export const loadWishlist = () => {
  if (typeof window === "undefined") return [];
  try {
    const saved = JSON.parse(localStorage.getItem(WISHLIST_KEY));
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
};

const persistWishlist = (items) => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(WISHLIST_KEY, JSON.stringify(items));
  } catch {
    // storage full or unavailable
  }
};

const wishlistSlice = createSlice({
  name: "wishlist",
  // Starts empty on both server and client so the first render matches;
  // StoreProvider loads the saved list right after hydration.
  initialState: {
    items: [],
  },
  reducers: {
    addToWishlist: (state, action) => {
      const product = action.payload;
      if (!state.items.some((item) => item.id === product.id)) {
        state.items.push({
          id: product.id,
          name: product.name,
          price: product.price,
          image: product.image,
        });
      }
      persistWishlist(state.items);
    },

    removeFromWishlist: (state, action) => {
      state.items = state.items.filter((item) => item.id !== action.payload);
      persistWishlist(state.items);
    },

    toggleWishlist: (state, action) => {
      const product = action.payload;
      const exists = state.items.some((item) => item.id === product.id);
      state.items = exists
        ? state.items.filter((item) => item.id !== product.id)
        : [
            ...state.items,
            { id: product.id, name: product.name, price: product.price, image: product.image },
          ];
      persistWishlist(state.items);
    },

    hydrateWishlist: (state, action) => {
      state.items = Array.isArray(action.payload) ? action.payload : [];
    },

    clearWishlist: (state) => {
      state.items = [];
      persistWishlist(state.items);
    },
  },
});

export const {
  addToWishlist,
  removeFromWishlist,
  toggleWishlist,
  clearWishlist,
  hydrateWishlist,
} = wishlistSlice.actions;

export const selectWishlistItems = (state) => state.wishlist.items;

export const selectIsWishlisted = (id) => (state) =>
  state.wishlist.items.some((item) => item.id === id);

export default wishlistSlice.reducer;
