import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/session";
import { productCreateSchema } from "@/lib/validations";
import { listProducts, PRODUCTS_CACHE_TAG, toProductResponse } from "@/services/products";

export const GET = route(async () => NextResponse.json(await listProducts()));

export const POST = route(async (request) => {
  await requireAdmin(request);
  const input = await readJson(request, productCreateSchema);

  const db = await getDb();
  const product = { ...input, rating: input.rating ?? 0, createdAt: new Date() };
  const { insertedId } = await db.collection("products").insertOne(product);
  revalidateTag(PRODUCTS_CACHE_TAG);

  return NextResponse.json(toProductResponse({ ...product, _id: insertedId }), { status: 201 });
});
