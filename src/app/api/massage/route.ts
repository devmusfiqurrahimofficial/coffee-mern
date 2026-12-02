// The "massage" spelling is part of the existing public URL, so it is kept.
import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { afterCursor, NEWEST_FIRST, readPageParams, toPage } from "@/lib/pagination";
import { enforceRateLimit } from "@/lib/rateLimit";
import { requireAdmin } from "@/lib/session";
import { messageCreateSchema } from "@/lib/validations";

export const GET = route(async (request) => {
  await requireAdmin(request);
  const { limit, cursor } = readPageParams(request.nextUrl.searchParams);
  const db = await getDb();
  const rows = await db
    .collection("messages")
    .find(afterCursor({}, cursor))
    .sort(NEWEST_FIRST)
    .limit(limit + 1)
    .toArray();
  const { items, headers } = toPage(rows, limit);
  return NextResponse.json(items, { headers: { ...headers, "Cache-Control": "private, no-store" } });
});

export const POST = route(async (request) => {
  await enforceRateLimit(request, { key: "contact", limit: 5, windowMs: 10 * 60_000 });
  const input = await readJson(request, messageCreateSchema);

  const message = { ...input, status: "unread", replies: [], createdAt: new Date() };
  const db = await getDb();
  const { insertedId } = await db.collection("messages").insertOne(message);
  return NextResponse.json({ ...message, _id: String(insertedId) }, { status: 201 });
});
