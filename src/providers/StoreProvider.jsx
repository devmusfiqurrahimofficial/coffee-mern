"use client";

import { setupListeners } from "@reduxjs/toolkit/query";
import { useEffect, useState } from "react";
import { Provider } from "react-redux";
import { baseApi } from "../redux/api/baseApi";
// Imported so their endpoints are registered before the cache is seeded.
import "../redux/api/contentApi/contentApi";
import "../redux/api/productsApi/productsApi";
import "../redux/api/settingsApi/settingsApi";
import { hydrateWishlist, loadWishlist } from "../redux/features/wishlistSlice/wishlistSlice";
import { makeStore } from "../redux/store";

/**
 * `initialData` is public data the server already has (products, CMS
 * content, store settings). It is put into the RTK Query cache before the
 * first render, so pages render complete on the server and in the browser
 * without a loading state, and the browser does not fetch it again.
 */
export default function StoreProvider({ initialData, children }) {
  const [store] = useState(() => {
    const created = makeStore();
    const entries = [
      ["getProducts", initialData?.products],
      ["getContent", initialData?.content],
      ["getSettings", initialData?.settings],
    ]
      .filter(([, value]) => value != null)
      .map(([endpointName, value]) => ({ endpointName, arg: undefined, value }));
    if (entries.length) created.dispatch(baseApi.util.upsertQueryEntries(entries));
    return created;
  });

  useEffect(() => {
    const unsubscribe = setupListeners(store.dispatch);
    store.dispatch(hydrateWishlist(loadWishlist()));
    return unsubscribe;
  }, [store]);

  return <Provider store={store}>{children}</Provider>;
}
