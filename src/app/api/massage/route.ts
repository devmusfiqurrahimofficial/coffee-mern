// The "massage" spelling is part of the existing public URL, so it is kept.
import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rateLimit";
import { requireAdmin } from "@/lib/session";
import { messageCreateSchema } from "@/lib/validations";

export const GET = route(async (request) => {
  await requireAdmin(request);
  const db = await getDb();
  const messages = await db.collection("messages").find().sort({ createdAt: -1 }).toArray();
  return NextResponse.json(messages, { headers: { "Cache-Control": "private, no-store" } });
});

export const POST = route(async (request) => {
  await enforceRateLimit(request, { key: "contact", limit: 5, windowMs: 10 * 60_000 });
  const input = await readJson(request, messageCreateSchema);

  const message = { ...input, status: "unread", replies: [], createdAt: new Date() };
  const db = await getDb();
  const { insertedId } = await db.collection("messages").insertOne(message);
  return NextResponse.json({ ...message, _id: String(insertedId) }, { status: 201 });
});
