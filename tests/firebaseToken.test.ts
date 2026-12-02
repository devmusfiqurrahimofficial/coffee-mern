import { generateKeyPairSync, type KeyObject } from "crypto";
import { SignJWT } from "jose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearCertCache, verifyFirebaseIdToken } from "@/lib/firebaseToken";

const PROJECT = "coffee-test";
const google = generateKeyPairSync("rsa", { modulusLength: 2048 });
const attacker = generateKeyPairSync("rsa", { modulusLength: 2048 });
const googlePublicPem = google.publicKey.export({ type: "spki", format: "pem" }).toString();

async function makeToken(claims: Record<string, unknown> = {}, key: KeyObject = google.privateKey, kid = "key-1") {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    email: "Customer@Example.com",
    email_verified: true,
    auth_time: now - 10,
    aud: PROJECT,
    iss: `https://securetoken.google.com/${PROJECT}`,
    sub: "firebase-uid-1",
    iat: now - 10,
    exp: now + 3600,
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid })
    .sign(key);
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
    await expect(verifyFirebaseIdToken(await makeToken())).resolves.toEqual({
      uid: "firebase-uid-1",
      email: "customer@example.com",
      emailVerified: true,
    });
  });

  it("rejects an unsigned token (the old fallback accepted these)", async () => {
    const payload = (await makeToken()).split(".")[1];
    const unsignedHeader = Buffer.from(JSON.stringify({ alg: "none", kid: "key-1" })).toString("base64url");
    await expect(verifyFirebaseIdToken(`${unsignedHeader}.${payload}.`)).resolves.toBeNull();
  });

  it("rejects a token signed with another key", async () => {
    await expect(verifyFirebaseIdToken(await makeToken({}, attacker.privateKey))).resolves.toBeNull();
  });

  it("rejects HS256 tokens signed with the public key (algorithm confusion)", async () => {
    const secret = new TextEncoder().encode(googlePublicPem);
    const forged = await new SignJWT({ email: "admin@example.com", auth_time: 1, aud: PROJECT, iss: `https://securetoken.google.com/${PROJECT}`, sub: "x" })
      .setProtectedHeader({ alg: "HS256", kid: "key-1" })
      .sign(secret);
    await expect(verifyFirebaseIdToken(forged)).resolves.toBeNull();
  });

  it("rejects tokens for another project, unknown keys and expired tokens", async () => {
    await expect(verifyFirebaseIdToken(await makeToken({ aud: "other-project" }))).resolves.toBeNull();
    await expect(verifyFirebaseIdToken(await makeToken({}, google.privateKey, "unknown-kid"))).resolves.toBeNull();
    await expect(verifyFirebaseIdToken(await makeToken({ exp: Math.floor(Date.now() / 1000) - 60 }))).resolves.toBeNull();
  });

  it("only accepts recent sign-ins (auth_time within 5 minutes)", async () => {
    const now = Math.floor(Date.now() / 1000);
    await expect(verifyFirebaseIdToken(await makeToken({ auth_time: now - 10 * 60 }))).resolves.toBeNull();
    await expect(verifyFirebaseIdToken(await makeToken({ auth_time: now - 4 * 60 }))).resolves.not.toBeNull();
  });

  it("reports unverified emails so they cannot be granted admin", async () => {
    const identity = await verifyFirebaseIdToken(await makeToken({ email_verified: false }));
    expect(identity?.emailVerified).toBe(false);
  });

  it("caches Google keys between calls", async () => {
    await verifyFirebaseIdToken(await makeToken());
    await verifyFirebaseIdToken(await makeToken());
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
