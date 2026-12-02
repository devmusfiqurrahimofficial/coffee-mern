import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { ApiError, readJson, route, toObjectId } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/session";
import { productUpdateSchema } from "@/lib/validations";
import { getProductById, PRODUCTS_CACHE_TAG, toProductResponse, type ProductDoc } from "@/services/products";

type Params = { id: string };

export const GET = route<Params>(async (_request, { params }) => {
  const id = toObjectId((await params).id, "product id");
  const product = await getProductById(await getDb(), id);
  if (!product) throw new ApiError(404, "Product not found");
  return NextResponse.json(product);
});

export const PATCH = route<Params>(async (request, { params }) => {
  await requireAdmin(request);
  const id = toObjectId((await params).id, "product id");
  const update = await readJson(request, productUpdateSchema);

  const db = await getDb();
  const updated = await db
    .collection<ProductDoc>("products")
    .findOneAndUpdate({ _id: id }, { $set: { ...update, updatedAt: new Date() } }, { returnDocument: "after" });
  if (!updated) throw new ApiError(404, "Product not found");

  revalidateTag(PRODUCTS_CACHE_TAG);
  return NextResponse.json(toProductResponse(updated));
});

export const DELETE = route<Params>(async (request, { params }) => {
  await requireAdmin(request);
  const id = toObjectId((await params).id, "product id");

  const db = await getDb();
  const { deletedCount } = await db.collection("products").deleteOne({ _id: id });
  if (!deletedCount) throw new ApiError(404, "Product not found");

  revalidateTag(PRODUCTS_CACHE_TAG);
  return NextResponse.json({ success: true });
});
