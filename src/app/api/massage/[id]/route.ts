import { NextResponse } from "next/server";
import type { Reply } from "@/types";
import { ApiError, readJson, route, toObjectId } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/session";
import { messageReplySchema } from "@/lib/validations";

type Params = { id: string };

/** Adds an admin reply and marks the message as read. */
export const PATCH = route<Params>(async (request, { params }) => {
  await requireAdmin(request);
  const id = toObjectId((await params).id, "message id");
  const { reply: text } = await readJson(request, messageReplySchema);

  const reply = { name: "admin", text, createdAt: new Date() };
  const db = await getDb();
  const updated = await db
    .collection<{ replies: Reply[]; status: string }>("messages")
    .findOneAndUpdate({ _id: id }, { $push: { replies: reply }, $set: { status: "read" } }, { returnDocument: "after" });
  if (!updated) throw new ApiError(404, "Message not found");

  return NextResponse.json({ ...updated, reply });
});

export const DELETE = route<Params>(async (request, { params }) => {
  await requireAdmin(request);
  const id = toObjectId((await params).id, "message id");

  const db = await getDb();
  const { deletedCount } = await db.collection("messages").deleteOne({ _id: id });
  if (!deletedCount) throw new ApiError(404, "Message not found");

  return NextResponse.json({ success: true });
});
