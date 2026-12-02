import { revalidateTag } from "next/cache";
import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { ApiError, readJson, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { afterCursor, NEWEST_FIRST, readPageParams, toPage } from "@/lib/pagination";
import { enforceRateLimit } from "@/lib/rateLimit";
import { getSessionUser, requireAdmin } from "@/lib/session";
import { reviewCreateSchema } from "@/lib/validations";
import { PRODUCTS_CACHE_TAG } from "@/services/products";

/** Reviews for the admin moderation screen, newest first, cursor-paginated. */
export const GET = route(async (request) => {
  await requireAdmin(request);
  const { limit, cursor } = readPageParams(request.nextUrl.searchParams);
  const db = await getDb();
  const rows = await db
    .collection("reviews")
    .find(afterCursor({}, cursor))
    .sort(NEWEST_FIRST)
    .limit(limit + 1)
    .toArray();
  const { items, headers } = toPage(rows, limit);
  return NextResponse.json(items, { headers: { ...headers, "Cache-Control": "private, no-store" } });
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
