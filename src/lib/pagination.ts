import { ObjectId, type Filter, type Document } from "mongodb";
import { ApiError, intParam } from "./http";

/**
 * Cursor pagination for newest-first lists, sorted by { createdAt: -1, _id: -1 }.
 * The cursor is the (createdAt, _id) of the last row the client received, so
 * pages stay stable while new rows are added (unlike skip/limit).
 *
 * Lists keep their array response shape; the next cursor is sent in the
 * X-Next-Cursor header. Without ?limit, a list returns at most MAX_PAGE rows.
 */
export const MAX_PAGE = 1000;
export const NEWEST_FIRST = { createdAt: -1, _id: -1 } as const;

interface Cursor {
  createdAt: Date;
  id: ObjectId;
}

export function encodeCursor(row: { createdAt?: Date | string; _id: ObjectId | string }): string {
  const createdAt = row.createdAt ? new Date(row.createdAt).toISOString() : "";
  return Buffer.from(`${createdAt}|${String(row._id)}`).toString("base64url");
}

export function decodeCursor(value: string): Cursor {
  const [iso, id] = Buffer.from(value, "base64url").toString().split("|");
  const createdAt = new Date(iso);
  if (!id || !ObjectId.isValid(id) || Number.isNaN(createdAt.getTime())) throw new ApiError(400, "Invalid cursor");
  return { createdAt, id: new ObjectId(id) };
}

/** Adds the "older than the cursor" condition to a filter. */
export function afterCursor<T extends Document>(filter: Filter<T>, cursor: Cursor | null): Filter<T> {
  if (!cursor) return filter;
  const older = {
    $or: [{ createdAt: { $lt: cursor.createdAt } }, { createdAt: cursor.createdAt, _id: { $lt: cursor.id } }],
  };
  return (Object.keys(filter).length ? { $and: [filter, older] } : older) as Filter<T>;
}

export function readPageParams(searchParams: URLSearchParams, defaultLimit = MAX_PAGE) {
  const raw = searchParams.get("cursor");
  return {
    limit: intParam(searchParams.get("limit"), defaultLimit, MAX_PAGE),
    cursor: raw ? decodeCursor(raw.slice(0, 200)) : null,
  };
}

/**
 * Takes rows fetched with limit + 1 and returns the page plus the headers
 * that tell the client whether more rows exist.
 */
export function toPage<T extends { createdAt?: Date | string; _id: ObjectId | string }>(rows: T[], limit: number) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const headers: Record<string, string> = {};
  if (hasMore) headers["X-Next-Cursor"] = encodeCursor(items[items.length - 1]);
  return { items, headers };
}
