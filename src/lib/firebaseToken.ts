import { createPublicKey } from "crypto";
import { decodeProtectedHeader, jwtVerify, type JWTPayload } from "jose";

// Verifies Firebase ID tokens the way Firebase documents for third-party JWT
// libraries: https://firebase.google.com/docs/auth/admin/verify-id-tokens
const CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

/** A session may only be created from a sign-in that happened this recently. */
export const MAX_AUTH_AGE_SECONDS = 5 * 60;

let certCache: { certs: Record<string, string>; expiresAt: number } | undefined;

async function getGoogleCerts(): Promise<Record<string, string>> {
  if (certCache && Date.now() < certCache.expiresAt) return certCache.certs;

  const response = await fetch(CERTS_URL, { signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error(`Could not load Firebase signing keys (${response.status})`);

  const certs = (await response.json()) as Record<string, string>;
  const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get("cache-control") ?? "")?.[1] ?? 3600);
  certCache = { certs, expiresAt: Date.now() + maxAge * 1000 };
  return certs;
}

export interface FirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
}

function getFirebaseProjectId(): string | undefined {
  return process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
}

/**
 * Returns the verified identity, or null when the token is invalid in any way,
 * including a sign-in older than MAX_AUTH_AGE_SECONDS.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<FirebaseIdentity | null> {
  const projectId = getFirebaseProjectId();
  if (!projectId) throw new Error("FIREBASE_PROJECT_ID is not configured");

  let header;
  try {
    header = decodeProtectedHeader(idToken);
  } catch {
    return null;
  }
  if (header.alg !== "RS256" || !header.kid) return null;

  const cert = (await getGoogleCerts())[header.kid];
  if (!cert) return null;

  let payload: JWTPayload;
  try {
    const key = createPublicKey(cert);
    ({ payload } = await jwtVerify(idToken, key, {
      algorithms: ["RS256"],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
      requiredClaims: ["sub", "exp", "iat"],
    }));
  } catch {
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const authTime = Number(payload.auth_time);
  if (!payload.sub || !Number.isFinite(authTime) || authTime > nowSeconds + 60) return null;
  if (nowSeconds - authTime > MAX_AUTH_AGE_SECONDS) return null;
  if (typeof payload.email !== "string" || !payload.email) return null;

  return {
    uid: payload.sub,
    email: payload.email.toLowerCase(),
    emailVerified: payload.email_verified === true,
  };
}

/** Test helper. */
export function clearCertCache() {
  certCache = undefined;
}
