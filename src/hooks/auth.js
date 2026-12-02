"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { baseApi } from "../redux/api/baseApi";
import {
  useEndAllSessionsMutation,
  useEndSessionMutation,
  useGetSessionQuery,
} from "../redux/api/sessionApi/sessionApi";
import { clearWishlist } from "../redux/features/wishlistSlice/wishlistSlice";

// The Firebase SDK (~100 KB plus an auth iframe) is loaded on demand, so
// pages that never need it, and guests, don't download it.
const loadFirebaseAuth = () =>
  Promise.all([import("firebase/auth"), import("../firebase.config")]).then(([sdk, config]) => ({
    ...sdk,
    auth: config.getFirebaseAuth(),
  }));

/**
 * The Firebase user (for name, photo and ID tokens).
 * Pass `{ enabled: false }` to skip loading Firebase entirely.
 */
export const useAuth = ({ enabled = true } = {}) => {
  const [user, setUser] = useState(null);
  // Start as "loading" so the server render and the first client render
  // match, and nothing treats the user as logged out before Firebase has
  // restored the session.
  const [loading, setLoading] = useState(true);
  const wasSignedIn = useRef(false);

  useEffect(() => {
    let unsubscribe = () => {};
    let cancelled = false;

    if (!enabled) {
      const id = setTimeout(() => {
        setUser(null);
        setLoading(false);
      }, 0);
      return () => clearTimeout(id);
    }

    loadFirebaseAuth()
      .then(({ auth, onAuthStateChanged }) => {
        if (cancelled) return;
        if (!auth) {
          // Firebase isn't configured: there's no session to wait for.
          setLoading(false);
          return;
        }
        unsubscribe = onAuthStateChanged(auth, (currentUser) => {
          if (wasSignedIn.current && !currentUser) {
            try {
              localStorage.removeItem("wishlist");
            } catch {
              // storage unavailable — ignore
            }
          }
          wasSignedIn.current = Boolean(currentUser);
          setUser(currentUser);
          setLoading(false);
        });
      })
      .catch(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [enabled]);

  return { user, loading };
};

/**
 * For storefront UI (nav, wishlist): asks the server whether there is a
 * session first, and only loads Firebase for signed-in visitors.
 * `session` is `{ email, role }` from the server; `user` is the Firebase user.
 */
export const useSiteUser = () => {
  const { data, isLoading: sessionLoading } = useGetSessionQuery();
  const session = data?.user ?? null;
  const { user, loading: firebaseLoading } = useAuth({ enabled: Boolean(session) });

  return {
    session,
    user: session ? user : null,
    loading: sessionLoading || (Boolean(session) && firebaseLoading),
  };
};

/**
 * Signs out of Firebase and the server session, and drops cached user data.
 * With `{ everywhere: true }` every other device is signed out too.
 */
export const useSignOut = () => {
  const dispatch = useDispatch();
  const [endSession] = useEndSessionMutation();
  const [endAllSessions] = useEndAllSessionsMutation();

  return useCallback(
    async ({ everywhere = false } = {}) => {
      await (everywhere ? endAllSessions() : endSession()).unwrap().catch(() => {});
      const { auth, signOut } = await loadFirebaseAuth();
      if (auth) await signOut(auth);
      dispatch(clearWishlist());
      dispatch(baseApi.util.resetApiState());
    },
    [dispatch, endSession, endAllSessions]
  );
};
