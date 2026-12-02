import { ObjectId } from "mongodb";
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/http";
import { afterCursor, decodeCursor, encodeCursor, MAX_PAGE, readPageParams, toPage } from "@/lib/pagination";

const row = (minutesAgo: number) => ({ _id: new ObjectId(), createdAt: new Date(Date.now() - minutesAgo * 60_000) });

describe("cursor pagination", () => {
  it("round-trips a cursor", () => {
    const r = row(1);
    const cursor = decodeCursor(encodeCursor(r));
    expect(cursor.id.equals(r._id)).toBe(true);
    expect(cursor.createdAt.getTime()).toBe(r.createdAt.getTime());
  });

  it("rejects garbage cursors", () => {
    expect(() => decodeCursor("not-a-cursor")).toThrow(ApiError);
    expect(() => decodeCursor(Buffer.from('2024-01-01|{"$gt":""}').toString("base64url"))).toThrow(ApiError);
  });

  it("returns a next cursor only when more rows exist", () => {
    const rows = [row(1), row(2), row(3)];
    expect(toPage(rows, 3).headers).toEqual({});
    const page = toPage(rows, 2);
    expect(page.items).toHaveLength(2);
    expect(page.headers["X-Next-Cursor"]).toBe(encodeCursor(rows[1]));
  });

  it("caps the page size and keeps the caller's filter", () => {
    expect(readPageParams(new URLSearchParams("limit=999999")).limit).toBe(MAX_PAGE);
    const cursor = decodeCursor(encodeCursor(row(5)));
    expect(afterCursor({ status: "pending" }, cursor)).toHaveProperty("$and");
    expect(afterCursor({}, null)).toEqual({});
  });
});
