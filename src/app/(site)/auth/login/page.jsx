import { Suspense } from "react";
import Login from "../../../../views/Auth/Login";

export const metadata = {
  title: "Customer Login - Coffee Mern",
};

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen p-10 text-center">Loading...</div>}>
      <Login />
    </Suspense>
  );
}
