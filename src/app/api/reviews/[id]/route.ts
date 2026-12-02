import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { ApiError, route, toObjectId } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/session";
import { PRODUCTS_CACHE_TAG } from "@/services/products";

type Params = { id: string };

// GET takes a product id (reviews of that product); DELETE takes a review id.
export const GET = route<Params>(async (_request, { params }) => {
  const productId = (await params).id;
  const db = await getDb();
  const reviews = await db
    .collection("reviews")
    .find({ productId }, { projection: { email: 0, userEmail: 0 } })
    .sort({ createdAt: -1 })
    .toArray();

  const count = reviews.length;
  const total = reviews.reduce((sum, review) => sum + (Number(review.rating) || 0), 0);
  const average = count ? Math.round((total / count) * 10) / 10 : 0;

  return NextResponse.json({ reviews, average, count });
});

export const DELETE = route<Params>(async (request, { params }) => {
  await requireAdmin(request);
  const id = toObjectId((await params).id, "review id");

  const db = await getDb();
  const { deletedCount } = await db.collection("reviews").deleteOne({ _id: id });
  if (!deletedCount) throw new ApiError(404, "Review not found");

  revalidateTag(PRODUCTS_CACHE_TAG);
  return NextResponse.json({ success: true });
});
