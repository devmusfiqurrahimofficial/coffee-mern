import type { Metadata } from "next";
import type { ReactNode } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ACCESS_COOKIE, isAdmin, verifySession } from "@/lib/session";
import { AdminRoute } from "@/PrivateRoute/AdminRoute";
import DashboardLayout from "@/components/Layout/DashboardLayout";

export const metadata: Metadata = {
  title: "Admin Dashboard - Coffee Mern",
  robots: { index: false, follow: false },
};

// The session is checked on the server, so dashboard markup is never sent
// to someone who isn't a signed-in admin.
export default async function DashboardRootLayout({ children }: { children: ReactNode }) {
  const user = await verifySession((await cookies()).get(ACCESS_COOKIE)?.value);
  if (!user) redirect("/admin/login?redirect=/dashboard");

  if (!isAdmin(user)) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#EAE7DE] p-5 text-center">
        <p className="text-xs font-bold uppercase tracking-[0.25em] text-[var(--color-primary)]">Restricted area</p>
        <h1 className="font-serif text-4xl font-black text-[var(--color-text)]">Admin access only</h1>
        <p className="max-w-md text-sm text-neutral-500">
          The dashboard is limited to administrators. You are signed in as{" "}
          <span className="font-semibold text-[var(--color-text)]">{user.email}</span>, which does not have admin
          permission.
        </p>
        <Link
          href="/"
          className="mt-2 rounded-full bg-[var(--color-text)] px-6 py-3.5 text-sm font-semibold uppercase tracking-wider text-white transition hover:bg-[var(--color-primary)]"
        >
          Back to Home
        </Link>
      </main>
    );
  }

  return (
    <AdminRoute>
      <DashboardLayout>{children}</DashboardLayout>
    </AdminRoute>
  );
}
