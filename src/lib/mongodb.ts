import { MongoClient, type Db } from "mongodb";
import { ApiError } from "./http";
import { ensureIndexes } from "./dbIndexes";

// Reuse one client per server process. In dev, hot reloads re-run this
// module, so the promise is parked on globalThis to avoid leaking pools.
const globalForMongo = globalThis as typeof globalThis & {
  _mongoClientPromise?: Promise<MongoClient>;
};

function getClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new ApiError(503, "Database is not configured.");

  globalForMongo._mongoClientPromise ??= new MongoClient(uri, {
    maxPoolSize: 10,
    maxIdleTimeMS: 30_000,
    serverSelectionTimeoutMS: 5_000,
  })
    .connect()
    .catch((error: unknown) => {
      // Let the next request retry instead of caching a failed connection.
      globalForMongo._mongoClientPromise = undefined;
      console.error("MongoDB connection failed:", error);
      throw new ApiError(503, "Database is temporarily unavailable. Please try again later.");
    });

  return globalForMongo._mongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  const db = client.db(process.env.MONGODB_DB || "mydatabase");
  void ensureIndexes(db);
  return db;
}
