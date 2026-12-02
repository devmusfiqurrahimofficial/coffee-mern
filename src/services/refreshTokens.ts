import { createHash, randomBytes, randomUUID } from "crypto";
import type { Db } from "mongodb";
import type { SessionUser } from "@/types";
import { REFRESH_TTL_SECONDS } from "@/lib/tokens";

/**
 * Refresh tokens: random 32-byte values. Only their SHA-256 hash is stored,
 * so a database leak does not reveal usable tokens. Every refresh rotates the
 * token; presenting an already-used token again (after a short grace period
 * for parallel tabs) is treated as theft and revokes that whole device
 * session ("family"). The TTL index on expiresAt deletes old rows.
 */
export interface RefreshTokenDoc {
  tokenHash: string;
  family: string;
  userId: string;
  email: string;
  role: SessionUser["role"];
  emailVerified: boolean;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
}

export const REFRESH_COLLECTION = "refreshTokens";
/** Two tabs refreshing at the same moment both present the same token. */
export const REUSE_GRACE_MS = 20_000;

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const collection = (db: Db) => db.collection<RefreshTokenDoc>(REFRESH_COLLECTION);

export interface IssuedRefresh {
  token: string;
  family: string;
  user: SessionUser;
}

async function insertToken(db: Db, user: SessionUser, family: string, now: Date): Promise<IssuedRefresh> {
  const token = randomBytes(32).toString("base64url");
  await collection(db).insertOne({
    tokenHash: hashToken(token),
    family,
    userId: user.userId,
    email: user.email,
    role: user.role,
    emailVerified: user.emailVerified === true,
    createdAt: now,
    expiresAt: new Date(now.getTime() + REFRESH_TTL_SECONDS * 1000),
    usedAt: null,
    revokedAt: null,
  });
  return { token, family, user };
}

/** Starts a new device session after sign-in. */
export function issueRefreshToken(db: Db, user: SessionUser, now = new Date()): Promise<IssuedRefresh> {
  return insertToken(db, user, randomUUID(), now);
}

export type RotateResult = { ok: true; issued: IssuedRefresh } | { ok: false; reason: "invalid" | "reused" };

/** Swaps a valid refresh token for a new one in the same family. */
export async function rotateRefreshToken(db: Db, token: string, now = new Date()): Promise<RotateResult> {
  const tokenHash = hashToken(token);
  const tokens = collection(db);

  // Atomic: only one request can mark a token as used.
  const claimed = await tokens.findOneAndUpdate(
    { tokenHash, usedAt: null, revokedAt: null, expiresAt: { $gt: now } },
    { $set: { usedAt: now } }
  );
  if (claimed) return { ok: true, issued: await insertToken(db, toUser(claimed), claimed.family, now) };

  const existing = await tokens.findOne({ tokenHash });
  if (!existing || existing.revokedAt || existing.expiresAt <= now) return { ok: false, reason: "invalid" };

  // Used already. Within the grace period it is a parallel request from the
  // same browser; after that, someone is replaying a stolen token.
  if (existing.usedAt && now.getTime() - existing.usedAt.getTime() <= REUSE_GRACE_MS) {
    const familyRevoked = await tokens.countDocuments({ family: existing.family, revokedAt: { $ne: null } }, { limit: 1 });
    if (familyRevoked) return { ok: false, reason: "invalid" };
    return { ok: true, issued: await insertToken(db, toUser(existing), existing.family, now) };
  }

  await revokeFamily(db, existing.family, now);
  return { ok: false, reason: "reused" };
}

/** Logs out one device. */
export async function revokeFamily(db: Db, family: string, now = new Date()): Promise<void> {
  await collection(db).updateMany({ family, revokedAt: null }, { $set: { revokedAt: now } });
}

/** Logs out the device that owns this refresh token. */
export async function revokeByToken(db: Db, token: string, now = new Date()): Promise<void> {
  const doc = await collection(db).findOne({ tokenHash: hashToken(token) }, { projection: { family: 1 } });
  if (doc) await revokeFamily(db, doc.family, now);
}

/** "Log out of all devices". */
export async function revokeAllForUser(db: Db, userId: string, now = new Date()): Promise<number> {
  const { modifiedCount } = await collection(db).updateMany({ userId, revokedAt: null }, { $set: { revokedAt: now } });
  return modifiedCount;
}

function toUser(doc: RefreshTokenDoc): SessionUser {
  return { userId: doc.userId, email: doc.email, role: doc.role, emailVerified: doc.emailVerified };
}
