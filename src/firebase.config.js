import { getApps, initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";

// Next.js only exposes NEXT_PUBLIC_* variables to the browser, and they must
// be referenced literally so the values are inlined at build time.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Object.values(firebaseConfig).every(Boolean);

// Firebase starts on first use, not on import. Starting Auth opens a hidden
// iframe and downloads ~130 KB, and Next.js loads this module early when it
// prefetches the login page, so starting it on import slowed every page.
let authInstance = null;

/** The Firebase app, or null on the server / when Firebase isn't configured. */
export function getFirebaseApp() {
  if (typeof window === "undefined" || !isFirebaseConfigured) return null;
  return getApps()[0] ?? initializeApp(firebaseConfig);
}

/** The Firebase Auth instance, or null on the server / when not configured. */
export function getFirebaseAuth() {
  const app = getFirebaseApp();
  if (!app) return null;
  authInstance ??= getAuth(app);
  return authInstance;
}

// Firestore and Storage live in firebase.profile.js: only the profile page uses them.
