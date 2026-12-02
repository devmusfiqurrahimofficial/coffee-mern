import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { ApiError, route, toObjectId } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/session";
import { PRODUCTS_CACHE_TAG } from "@/services/products";

type Params = { id: string };
const REVIEWS_SHOWN = 100;

// GET takes a product id (reviews of that product); DELETE takes a review id.
export const GET = route<Params>(async (_request, { params }) => {
  const productId = (await params).id;
  if (productId.length > 64) throw new ApiError(400, "Invalid product id");
  const db = await getDb();
  const reviewsCol = db.collection("reviews");

  // The page shows the newest reviews; the average and count cover all of them.
  const [reviews, [stats]] = await Promise.all([
    reviewsCol
      .find({ productId }, { projection: { email: 0, userEmail: 0 } })
      .sort({ createdAt: -1 })
      .limit(REVIEWS_SHOWN)
      .toArray(),
    reviewsCol
      .aggregate<{ total: number; count: number }>([
        { $match: { productId } },
        {
          $group: {
            _id: null,
            total: { $sum: { $convert: { input: "$rating", to: "double", onError: 0, onNull: 0 } } },
            count: { $sum: 1 },
          },
        },
      ])
      .toArray(),
  ]);

  const count = stats?.count ?? 0;
  const average = count ? Math.round((stats.total / count) * 10) / 10 : 0;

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
