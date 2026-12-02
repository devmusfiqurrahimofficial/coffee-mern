// Profile data lives in Firestore (`users/{uid}`) and the photo in Firebase
// Storage (`profiles/{uid}`). The SDKs are large, so they are only
// downloaded when the profile page actually reads or saves something.

const loadSdks = () =>
  Promise.all([
    import("firebase/firestore"),
    import("firebase/storage"),
    import("firebase/auth"),
    import("./firebase.config"),
  ]).then(([firestore, storage, authSdk, { getFirebaseApp, getFirebaseAuth }]) => {
    const app = getFirebaseApp();
    const auth = getFirebaseAuth();
    if (!app) throw new Error("Firebase is not configured");
    return { firestore, storage, authSdk, auth, db: firestore.getFirestore(app), bucket: storage.getStorage(app) };
  });

/** The saved profile document, or null. */
export async function getProfileDoc(uid) {
  const { firestore, db } = await loadSdks();
  const snapshot = await firestore.getDoc(firestore.doc(db, "users", uid));
  return snapshot.exists() ? snapshot.data() : null;
}

/** Uploads a new profile photo and returns its download URL. */
export async function uploadProfilePhoto(uid, file) {
  const { storage, bucket } = await loadSdks();
  const photoRef = storage.ref(bucket, `profiles/${uid}`);
  await storage.uploadBytes(photoRef, file);
  return storage.getDownloadURL(photoRef);
}

/** Updates the Firebase account (name, photo) and merges the profile document. */
export async function saveProfile(uid, { displayName, photoURL, ...fields }) {
  const { firestore, db, authSdk, auth } = await loadSdks();
  if (auth?.currentUser) {
    await authSdk.updateProfile(auth.currentUser, { displayName, photoURL: photoURL || null });
  }
  await firestore.setDoc(
    firestore.doc(db, "users", uid),
    { uid, displayName, photoURL, ...fields, updatedAt: new Date().toISOString() },
    { merge: true }
  );
}
