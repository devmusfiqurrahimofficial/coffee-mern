import { initializeApp, getApps } from "firebase/app";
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

export const app =
  typeof window !== "undefined" && isFirebaseConfigured
    ? getApps()[0] ?? initializeApp(firebaseConfig)
    : null;

export const auth = app ? getAuth(app) : null;

// Firestore and Storage live in firebase.profile.js: only the profile page
// uses them, and importing them here added ~90 kB to every page.
