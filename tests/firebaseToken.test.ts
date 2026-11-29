import { generateKeyPairSync, type KeyObject } from "crypto";
import jwt from "jsonwebtoken";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCertCache, verifyFirebaseIdToken } from "@/lib/firebaseToken";

const PROJECT = "coffee-test";
const google = generateKeyPairSync("rsa", { modulusLength: 2048 });
const attacker = generateKeyPairSync("rsa", { modulusLength: 2048 });
const googlePublicPem = google.publicKey.export({ type: "spki", format: "pem" }).toString();

function makeToken(claims: Record<string, unknown> = {}, key: KeyObject = google.privateKey, kid = "key-1") {
  const now = Math.floor(Date.now() / 1000);
  return jwt.sign(
    {
      email: "Customer@Example.com",
      email_verified: true,
      auth_time: now - 10,
      aud: PROJECT,
      iss: `https://securetoken.google.com/${PROJECT}`,
      sub: "firebase-uid-1",
      exp: now + 3600,
      ...claims,
    },
    key.export({ type: "pkcs8", format: "pem" }),
    { algorithm: "RS256", keyid: kid }
  );
}

beforeEach(() => {
  process.env.FIREBASE_PROJECT_ID = PROJECT;
  clearCertCache();
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response(JSON.stringify({ "key-1": googlePublicPem }), {
          headers: { "cache-control": "public, max-age=600" },
        })
    )
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("verifyFirebaseIdToken", () => {
  it("accepts a token signed by Google for this project", async () => {
    await expect(verifyFirebaseIdToken(makeToken())).resolves.toEqual({
      uid: "firebase-uid-1",
      email: "customer@example.com",
      emailVerified: true,
    });
  });

  it("rejects an unsigned token (the old fallback accepted these)", async () => {
    const payload = makeToken().split(".")[1];
    const unsignedHeader = Buffer.from(JSON.stringify({ alg: "none", kid: "key-1" })).toString("base64url");
    await expect(verifyFirebaseIdToken(`${unsignedHeader}.${payload}.`)).resolves.toBeNull();
  });

  it("rejects a token signed with another key", async () => {
    await expect(verifyFirebaseIdToken(makeToken({}, attacker.privateKey))).resolves.toBeNull();
  });

  it("rejects HS256 tokens signed with the public key (algorithm confusion)", async () => {
    const forged = jwt.sign(
      { email: "admin@example.com", auth_time: 1, aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, sub: "x" },
      googlePublicPem,
      { algorithm: "HS256", keyid: "key-1" }
    );
    await expect(verifyFirebaseIdToken(forged)).resolves.toBeNull();
  });

  it("rejects tokens for another project, unknown keys and expired tokens", async () => {
    await expect(verifyFirebaseIdToken(makeToken({ aud: "other-project" }))).resolves.toBeNull();
    await expect(verifyFirebaseIdToken(makeToken({}, google.privateKey, "unknown-kid"))).resolves.toBeNull();
    await expect(verifyFirebaseIdToken(makeToken({ exp: Math.floor(Date.now() / 1000) - 60 }))).resolves.toBeNull();
  });

  it("reports unverified emails so they cannot be granted admin", async () => {
    const identity = await verifyFirebaseIdToken(makeToken({ email_verified: false }));
    expect(identity?.emailVerified).toBe(false);
  });

  it("caches Google keys between calls", async () => {
    await verifyFirebaseIdToken(makeToken());
    await verifyFirebaseIdToken(makeToken());
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
