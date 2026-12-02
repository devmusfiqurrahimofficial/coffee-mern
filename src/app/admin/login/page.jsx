import { Suspense } from "react";
import AdminLogin from "../../../views/Auth/AdminLogin";

export const metadata = {
  title: "Admin Login - Coffee Mern Dashboard",
};

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen p-10 text-center">Loadings...</div>}>
      <AdminLogin />
    </Suspense>
  );
}
