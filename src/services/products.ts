import type { Db, ObjectId } from "mongodb";
import { unstable_cache } from "next/cache";
import type { Product } from "@/types";
import { getDb } from "@/lib/mongodb";
import { usdToBdt } from "@/utils/currency";
import { toImageUrl } from "@/utils/imageUrl";

export const PRODUCTS_CACHE_TAG = "products";

export interface ProductDoc {
  _id: ObjectId;
  name: string;
  /** Stored in USD. */
  price: number;
  category?: string;
  description?: string;
  image?: string;
  weight?: string;
  badge?: string;
  rating?: number;
  createdAt?: Date;
  updatedAt?: Date;
}

type RatingStats = Map<string, { total: number; count: number }>;

/** Average rating per product, computed by MongoDB instead of loading every review. */
async function getRatingStats(db: Db, productIds?: string[]): Promise<RatingStats> {
  const pipeline = [
    ...(productIds ? [{ $match: { productId: { $in: productIds } } }] : []),
    {
      $group: {
        _id: "$productId",
        total: { $sum: { $convert: { input: "$rating", to: "double", onError: 0, onNull: 0 } } },
        count: { $sum: 1 },
      },
    },
  ];
  const rows = await db
    .collection("reviews")
    .aggregate<{ _id: string; total: number; count: number }>(pipeline)
    .toArray();
  return new Map(rows.map((row) => [String(row._id), { total: row.total, count: row.count }]));
}

export function toProductResponse(product: ProductDoc, stats?: RatingStats): Product {
  const id = String(product._id);
  const productStats = stats?.get(id);
  const reviewCount = productStats?.count ?? 0;
  const rating =
    productStats && reviewCount > 0
      ? Math.round((productStats.total / reviewCount) * 10) / 10
      : (product.rating ?? 0);

  return {
    _id: id,
    name: product.name,
    price: usdToBdt(product.price),
    category: product.category ?? "",
    description: product.description ?? "",
    image: toImageUrl(product.image),
    weight: product.weight ?? "",
    badge: product.badge ?? "",
    rating,
    reviewCount,
    createdAt: product.createdAt,
  };
}

async function loadProducts(): Promise<Product[]> {
  const db = await getDb();
  const [products, stats] = await Promise.all([
    db.collection<ProductDoc>("products").find().sort({ createdAt: -1 }).toArray(),
    getRatingStats(db),
  ]);
  return products.map((product) => toProductResponse(product, stats));
}

/**
 * The catalogue is public and read on almost every page, so it is cached on
 * the server and invalidated by tag whenever a product or review changes.
 */
export const listProducts = unstable_cache(loadProducts, ["products-list"], {
  tags: [PRODUCTS_CACHE_TAG],
  revalidate: 300,
});

export async function getProductById(db: Db, id: ObjectId): Promise<Product | null> {
  const [product, stats] = await Promise.all([
    db.collection<ProductDoc>("products").findOne({ _id: id }),
    getRatingStats(db, [String(id)]),
  ]);
  return product ? toProductResponse(product, stats) : null;
}
