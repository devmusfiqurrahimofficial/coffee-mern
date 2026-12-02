"use client";

import {
  signInWithPopup,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { useCreateSessionMutation, useGetSessionQuery } from "../../redux/api/sessionApi/sessionApi";
import { getFirebaseAuth } from "../../firebase.config";
import { safeRedirect } from "../../utils/safeRedirect";

const FIREBASE_CONFIGURATION_ERROR =
  "Login is unavailable because Firebase is not configured. Set the NEXT_PUBLIC_FIREBASE_* environment variables, then redeploy.";

// Turns any error (Firebase or RTK Query) into readable text
const getErrorText = (error) => {
  if (error?.status === "FETCH_ERROR") {
    return "Cannot reach the server. Please check your connection.";
  }
  if (error?.status) {
    return error.data?.error || `Server error ${error.status}`;
  }

  // Map common Firebase auth error codes to user-friendly messages
  const firebaseErrorMap = {
    "auth/invalid-credential": "Invalid email or password. Please try again.",
    "auth/user-not-found": "No account found with this email address.",
    "auth/wrong-password": "Incorrect password. Please try again.",
    "auth/invalid-email": "Please enter a valid email address.",
    "auth/too-many-requests": "Too many failed attempts. Please try again later.",
    "auth/network-request-failed": "Network error. Please check your connection.",
  };

  if (error?.code && firebaseErrorMap[error.code]) {
    return firebaseErrorMap[error.code];
  }
  return error?.code || error?.message || "Something went wrong.";
};

const Login = () => {
  const provider = new GoogleAuthProvider();
  const [loading, setLoading] = useState(false);
  const [createSession] = useCreateSessionMutation();
  const [message, setMessage] = useState({ type: "", text: "" });
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnTo = safeRedirect(searchParams?.get("redirect"), "/");
  // The server session (not the Firebase user remembered by the browser)
  // decides "already signed in". A remembered Firebase user without a server
  // session must sign in again; redirecting would bounce back here forever.
  const { data: session } = useGetSessionQuery();
  const signedIn = Boolean(session?.user);

  // Already logged in (e.g. opened /auth/login directly): skip the form.
  useEffect(() => {
    if (signedIn && !loading) {
      router.replace(returnTo);
    }
  }, [signedIn, loading, returnTo, router]);

  // Proves account ownership with a Firebase ID token; the server answers
  // with an httpOnly session cookie used by later API calls.
  const startSession = async (firebaseUser) => {
    await createSession(await firebaseUser.getIdToken()).unwrap();
  };

  // Google login (firebase authentication)
  const googleLogin = async () => {
    setLoading(true);
    setMessage({ type: "", text: "" });
    try {
      if (!getFirebaseAuth()) {
        throw new Error(FIREBASE_CONFIGURATION_ERROR);
      }
      const result = await signInWithPopup(getFirebaseAuth(), provider);

      if (!result.user?.email) {
        throw new Error("Your Google account has no email.");
      }

      await startSession(result.user);
      router.push(returnTo);
    } catch (error) {
      console.error("Google login failed:", error);
      setMessage({ type: "error", text: getErrorText(error) });
    } finally {
      setLoading(false);
    }
  };

  // React hook form
  const { register, handleSubmit } = useForm();

  // Email + password login (firebase authentication)
  const onSubmit = async (data) => {
    const { email, password } = data;
    setLoading(true);
    setMessage({ type: "", text: "" });
    try {
      if (!getFirebaseAuth()) {
        throw new Error(FIREBASE_CONFIGURATION_ERROR);
      }
      const userCredential = await signInWithEmailAndPassword(getFirebaseAuth(), email, password);

      await startSession(userCredential.user);

      setMessage({ type: "success", text: "Login successful!" });
      router.push(returnTo);
    } catch (error) {
      console.error("Sign in error:", error);
      setMessage({ type: "error", text: getErrorText(error) });
    } finally {
      setLoading(false);
    }
  };

  // loading state handle
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-5 text-black">
        <span className="loading loading-spinner loading-lg"></span>
      </div>
    );
  }

  return (
    <div>
      <div className="hero min-h-screen bg-[#EAE7DE]">
        <div className="hero-content flex-col ">
          <div className="card-title text-center text-4xl text-black font-bold mt-10">
            Login Now!
          </div>
          <div className="card bg-base-100 w-[500px] max-w-sm shrink-0 shadow-2xl">
            <div className="card-body">
              <form className="fieldset" onSubmit={handleSubmit(onSubmit)}>
                <label className="label">Email</label>
                <input
                  type="email"
                  className="input"
                  placeholder="Email"
                  {...register("email")}
                />
                <label className="label">Password</label>
                <input
                  type="password"
                  className="input"
                  placeholder="Password"
                  {...register("password")}
                />
                <div>
                  <a className="link link-hover">Forgot password?</a>
                </div>
                <button type="submit" className="btn btn-neutral mt-4">
                  Login
                </button>
              </form>
              {message.text && (
                <p
                  className={
                    message.type === "success" ? "text-green-500" : "text-red-500"
                  }
                >
                  {message.text}
                </p>
              )}
              <p className="text-center my-5">Or</p>
              <button className="btn btn-warning mb-5" onClick={googleLogin}>
                Login with Google
              </button>
              <p className="text-center">
                Don&apos;t have an account?{" "}
                <Link href="/auth/register" className="link link-hover">
                  Register
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;