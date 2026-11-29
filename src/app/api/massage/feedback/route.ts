import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";

/**
 * Public "Customer Feedback" list on the contact page: messages the team has
 * answered. Only the display name, message and replies are exposed, never
 * the sender's email.
 */
export const GET = route(async () => {
  const db = await getDb();
  const feedback = await db
    .collection("messages")
    .find(
      { "replies.0": { $exists: true } },
      { projection: { name: 1, message: 1, createdAt: 1, "replies.name": 1, "replies.text": 1, "replies.createdAt": 1 } }
    )
    .sort({ createdAt: -1 })
    .limit(12)
    .toArray();

  return NextResponse.json(feedback);
});
