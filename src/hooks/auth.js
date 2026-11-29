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
  const [loading, setLoading] = useState(Boolean(auth));
  const wasSignedIn = useRef(false);

  useEffect(() => {
    if (!auth) return undefined;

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
