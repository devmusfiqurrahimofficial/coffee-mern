"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useAuth } from "../hooks/auth";

// The dashboard layout already verified the admin session on the server.
// This only reacts to Firebase sign-out in this or another tab.
export const AdminRoute = ({ children }) => {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/admin/login");
  }, [loading, user, router]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-5 text-[var(--color-text)]">Loading...</div>
    );
  }

  return user ? children : null;
};
