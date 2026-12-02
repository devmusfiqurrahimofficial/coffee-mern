import type { Db } from "mongodb";

let pending: Promise<void> | undefined;

/**
 * Creates the indexes the API queries rely on. Runs once per server process;
 * createIndex is a no-op when the index already exists. Existing indexes are
 * never dropped here.
 */
export function ensureIndexes(db: Db): Promise<void> {
  pending ??= Promise.allSettled([
    db.collection("products").createIndex({ createdAt: -1 }),
    // Public product page: newest reviews of one product.
    db.collection("reviews").createIndex({ productId: 1, createdAt: -1 }),
    // Admin lists are paged by (createdAt, _id), so _id is part of each index.
    db.collection("reviews").createIndex({ createdAt: -1, _id: -1 }),
    db.collection("messages").createIndex({ createdAt: -1, _id: -1 }),
    db.collection("orders").createIndex({ createdAt: -1, _id: -1 }),
    db.collection("orders").createIndex({ status: 1, createdAt: -1, _id: -1 }),
    db.collection("orders").createIndex({ userEmail: 1, createdAt: -1, _id: -1 }),
    db.collection("orders").createIndex({ userId: 1, createdAt: -1, _id: -1 }),
    db.collection("orders").createIndex({ "customer.email": 1, createdAt: -1, _id: -1 }),
    db.collection("blogs").createIndex({ createdAt: -1 }),
    db.collection("blogs").createIndex({ featured: -1, createdAt: -1 }),
    db.collection("user").createIndex({ uid: 1 }, { unique: true }),
    db.collection("refreshTokens").createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection("refreshTokens").createIndex({ family: 1 }),
    db.collection("refreshTokens").createIndex({ userId: 1 }),
    // TTL: MongoDB deletes each refresh token once its expiresAt has passed.
    db.collection("refreshTokens").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]).then((results) => {
    for (const result of results) {
      if (result.status === "rejected") {
        console.warn("MongoDB index creation skipped:", (result.reason as Error).message);
      }
    }
  });
  return pending;
}
