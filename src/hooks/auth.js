"use client";

import { onAuthStateChanged, signOut } from "firebase/auth";
import { useCallback, useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { auth } from "../firebase.config";
import { baseApi } from "../redux/api/baseApi";
import { useEndSessionMutation } from "../redux/api/sessionApi/sessionApi";
import { clearWishlist } from "../redux/features/wishlistSlice/wishlistSlice";

export const useAuth = () => {
  const [user, setUser] = useState(null);
  // Always start as "loading" so the server render and the first client
  // render match, and nothing treats the user as logged out before Firebase
  // has restored the session.
  const [loading, setLoading] = useState(true);
  const wasSignedIn = useRef(false);

  useEffect(() => {
    if (!auth) {
      // Firebase isn't configured: there's no session to wait for.
      const id = setTimeout(() => setLoading(false), 0);
      return () => clearTimeout(id);
    }

    return onAuthStateChanged(auth, (currentUser) => {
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
  }, []);

  return { user, loading };
};

/** Signs out of Firebase and the server session, and drops cached user data. */
export const useSignOut = () => {
  const dispatch = useDispatch();
  const [endSession] = useEndSessionMutation();

  return useCallback(async () => {
    await endSession()
      .unwrap()
      .catch(() => {});
    if (auth) await signOut(auth);
    dispatch(clearWishlist());
    dispatch(baseApi.util.resetApiState());
  }, [dispatch, endSession]);
};
