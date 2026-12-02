import { NextResponse } from "next/server";
import type { Reply } from "@/types";
import { ApiError, readJson, route, toObjectId } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/session";
import { reviewReplySchema } from "@/lib/validations";

export const POST = route<{ id: string }>(async (request, { params }) => {
  await requireAdmin(request);
  const id = toObjectId((await params).id, "review id");
  const { text } = await readJson(request, reviewReplySchema);

  const reply = { name: "admin", text, createdAt: new Date() };
  const db = await getDb();
  const { matchedCount } = await db.collection<{ replies: Reply[] }>("reviews").updateOne({ _id: id }, { $push: { replies: reply } });
  if (!matchedCount) throw new ApiError(404, "Review not found");

  return NextResponse.json({ reviewId: String(id), reply }, { status: 201 });
});
