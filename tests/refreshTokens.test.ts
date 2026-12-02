import type { Db } from "mongodb";
import { describe, expect, it } from "vitest";
import {
  hashToken,
  issueRefreshToken,
  REUSE_GRACE_MS,
  revokeAllForUser,
  revokeByToken,
  rotateRefreshToken,
  type RefreshTokenDoc,
} from "@/services/refreshTokens";

/** Just enough of a MongoDB collection for the refresh-token service. */
function fakeDb() {
  const rows: RefreshTokenDoc[] = [];
  const matches = (row: RefreshTokenDoc, filter: Record<string, unknown>) =>
    Object.entries(filter).every(([key, cond]) => {
      const value = row[key as keyof RefreshTokenDoc];
      if (cond && typeof cond === "object" && !(cond instanceof Date)) {
        const c = cond as Record<string, unknown>;
        if ("$gt" in c) return (value as Date) > (c.$gt as Date);
        if ("$ne" in c) return value !== c.$ne;
      }
      return value === cond;
    });
  const collection = {
    insertOne: async (doc: RefreshTokenDoc) => void rows.push({ ...doc }),
    findOne: async (filter: Record<string, unknown>) => rows.find((r) => matches(r, filter)) ?? null,
    findOneAndUpdate: async (filter: Record<string, unknown>, update: { $set: Partial<RefreshTokenDoc> }) => {
      const row = rows.find((r) => matches(r, filter));
      if (!row) return null;
      const before = { ...row };
      Object.assign(row, update.$set);
      return before;
    },
    updateMany: async (filter: Record<string, unknown>, update: { $set: Partial<RefreshTokenDoc> }) => {
      const hit = rows.filter((r) => matches(r, filter));
      hit.forEach((r) => Object.assign(r, update.$set));
      return { modifiedCount: hit.length };
    },
    countDocuments: async (filter: Record<string, unknown>) => rows.filter((r) => matches(r, filter)).length,
  };
  return { db: { collection: () => collection } as unknown as Db, rows };
}

const user = { userId: "u1", email: "a@example.com", role: "customer" as const, emailVerified: true };

describe("refresh tokens", () => {
  it("stores only a hash of the token, with a 7-day expiry", async () => {
    const { db, rows } = fakeDb();
    const now = new Date();
    const { token } = await issueRefreshToken(db, user, now);
    expect(rows[0].tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(rows[0].expiresAt.getTime() - now.getTime()).toBe(7 * 24 * 3600 * 1000);
  });

  it("rotates: each refresh returns a new token in the same family", async () => {
    const { db } = fakeDb();
    const first = await issueRefreshToken(db, user);
    const result = await rotateRefreshToken(db, first.token);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.issued.token).not.toBe(first.token);
    expect(result.issued.family).toBe(first.family);
    expect(result.issued.user).toEqual(user);
  });

  it("treats reuse of an old token as theft and revokes the whole family", async () => {
    const { db } = fakeDb();
    const first = await issueRefreshToken(db, user);
    const start = new Date();
    const second = await rotateRefreshToken(db, first.token, start);
    if (!second.ok) throw new Error("expected rotation");

    const later = new Date(start.getTime() + REUSE_GRACE_MS + 1000);
    expect(await rotateRefreshToken(db, first.token, later)).toEqual({ ok: false, reason: "reused" });
    // The thief's reuse also kills the legitimate newer token.
    expect((await rotateRefreshToken(db, second.issued.token, later)).ok).toBe(false);
  });

  it("allows a parallel tab to reuse a token within the grace period", async () => {
    const { db } = fakeDb();
    const first = await issueRefreshToken(db, user);
    const now = new Date();
    expect((await rotateRefreshToken(db, first.token, now)).ok).toBe(true);
    expect((await rotateRefreshToken(db, first.token, new Date(now.getTime() + 2000))).ok).toBe(true);
  });

  it("rejects unknown, expired and revoked tokens", async () => {
    const { db } = fakeDb();
    expect((await rotateRefreshToken(db, "not-a-real-token")).ok).toBe(false);

    const old = await issueRefreshToken(db, user, new Date(Date.now() - 8 * 24 * 3600 * 1000));
    expect((await rotateRefreshToken(db, old.token)).ok).toBe(false);

    const loggedOut = await issueRefreshToken(db, user);
    await revokeByToken(db, loggedOut.token);
    expect((await rotateRefreshToken(db, loggedOut.token)).ok).toBe(false);
  });

  it("log out of all devices revokes every session of that user only", async () => {
    const { db } = fakeDb();
    const laptop = await issueRefreshToken(db, user);
    const phone = await issueRefreshToken(db, user);
    const someoneElse = await issueRefreshToken(db, { ...user, userId: "u2" });

    expect(await revokeAllForUser(db, "u1")).toBe(2);
    expect((await rotateRefreshToken(db, laptop.token)).ok).toBe(false);
    expect((await rotateRefreshToken(db, phone.token)).ok).toBe(false);
    expect((await rotateRefreshToken(db, someoneElse.token)).ok).toBe(true);
  });
});
