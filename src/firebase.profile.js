import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { app } from "./firebase.config";

// Kept separate from firebase.config.js so only the profile page downloads
// the Firestore and Storage SDKs.
export const db = app ? getFirestore(app) : null;
export const storage = app ? getStorage(app) : null;
