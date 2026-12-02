import { revalidateTag } from "next/cache";
import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { ApiError, readJson, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { enforceRateLimit } from "@/lib/rateLimit";
import { getSessionUser, requireAdmin } from "@/lib/session";
import { reviewCreateSchema } from "@/lib/validations";
import { PRODUCTS_CACHE_TAG } from "@/services/products";

/** Every review, newest first, for the admin moderation screen. */
export const GET = route(async (request) => {
  await requireAdmin(request);
  const db = await getDb();
  const reviews = await db.collection("reviews").find().sort({ createdAt: -1 }).toArray();
  return NextResponse.json(reviews);
});

export const POST = route(async (request) => {
  await enforceRateLimit(request, { key: "review", limit: 5, windowMs: 10 * 60_000 });
  const user = await getSessionUser(request);
  const input = await readJson(request, reviewCreateSchema);

  const db = await getDb();
  const productExists = await db
    .collection("products")
    .countDocuments({ _id: new ObjectId(input.productId) }, { limit: 1 });
  if (!productExists) throw new ApiError(404, "Product not found");

  const review = {
    productId: input.productId,
    name: input.name || "Anonymous",
    rating: input.rating,
    comment: input.comment,
    replies: [],
    createdAt: new Date(),
  };
  const { insertedId } = await db.collection("reviews").insertOne({ ...review, userEmail: user?.email ?? null });
  revalidateTag(PRODUCTS_CACHE_TAG);

  return NextResponse.json({ ...review, _id: String(insertedId) }, { status: 201 });
});
