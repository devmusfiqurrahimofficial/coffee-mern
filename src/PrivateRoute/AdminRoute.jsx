"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useGetSessionQuery } from "../redux/api/sessionApi/sessionApi";

// The dashboard layout already verified the admin session on the server.
// This only reacts when that server session ends while the page is open
// (logout here or in another tab, or "log out of all devices"). It follows
// the server session, not the Firebase login the browser remembers, so the
// two can never disagree and bounce the admin between pages.
export const AdminRoute = ({ children }) => {
  const router = useRouter();
  const { data, isSuccess } = useGetSessionQuery(undefined, { refetchOnFocus: true });
  const signedOut = isSuccess && !data?.user;

  useEffect(() => {
    if (signedOut) router.replace("/admin/login?redirect=/dashboard");
  }, [signedOut, router]);

  return signedOut ? null : children;
};
