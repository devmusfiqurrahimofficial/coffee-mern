import { cache } from "react";
import type { Product } from "@/types";
import { ApiError, toObjectId } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { toBlogResponse, type BlogDoc } from "./blogs";
import { getProductById } from "./products";

// Server-side copies of what GET /api/products/:id and /api/blogs/:id return,
// used to render detail pages (and their titles) without waiting for the
// browser. A JSON round trip gives the exact shape the API sends (dates as
// strings). Any failure returns null, so the page falls back to client fetch.

const toPlain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

function logUnexpected(what: string, error: unknown) {
  // Bad ids and "not found" are normal; only report real failures.
  if (!(error instanceof ApiError)) console.error(`Could not preload ${what}:`, error);
}

export const loadProductForPage = cache(async (id: string): Promise<Product | null> => {
  try {
    const product = await getProductById(await getDb(), toObjectId(id, "product id"));
    return product ? toPlain(product) : null;
  } catch (error) {
    logUnexpected(`product ${id}`, error);
    return null;
  }
});

export const loadBlogForPage = cache(async (id: string) => {
  try {
    const blog = await (await getDb()).collection<BlogDoc>("blogs").findOne({ _id: toObjectId(id, "blog id") });
    return blog ? toPlain(toBlogResponse(blog)) : null;
  } catch (error) {
    logUnexpected(`blog ${id}`, error);
    return null;
  }
});
