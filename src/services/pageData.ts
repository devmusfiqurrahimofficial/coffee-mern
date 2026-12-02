import { unstable_cache } from "next/cache";
import { cache } from "react";
import type { Product } from "@/types";
import { ApiError, toObjectId } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { BLOGS_CACHE_TAG, toBlogResponse, type BlogDoc } from "./blogs";
import { getProductById, PRODUCTS_CACHE_TAG } from "./products";

// Server-side copies of what GET /api/products/:id and /api/blogs/:id return,
// used to render detail pages (and their titles) without waiting for the
// browser. A JSON round trip gives the exact shape the API sends (dates as
// strings). Any failure returns null, so the page falls back to client fetch.
//
// Results are cached by tag, so the statically cached (ISR) detail pages are
// rebuilt as soon as an admin changes a product, review or blog post.

const toPlain = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const REVALIDATE_SECONDS = 300;

function logUnexpected(what: string, error: unknown) {
  // Bad ids and "not found" are normal; only report real failures.
  if (!(error instanceof ApiError)) console.error(`Could not preload ${what}:`, error);
}

const readProduct = unstable_cache(
  async (id: string): Promise<Product | null> => {
    const product = await getProductById(await getDb(), toObjectId(id, "product id"));
    return product ? toPlain(product) : null;
  },
  ["product-page"],
  { tags: [PRODUCTS_CACHE_TAG], revalidate: REVALIDATE_SECONDS }
);

const readBlog = unstable_cache(
  async (id: string) => {
    const blog = await (await getDb()).collection<BlogDoc>("blogs").findOne({ _id: toObjectId(id, "blog id") });
    return blog ? toPlain(toBlogResponse(blog)) : null;
  },
  ["blog-page"],
  { tags: [BLOGS_CACHE_TAG], revalidate: REVALIDATE_SECONDS }
);

export const loadProductForPage = cache(async (id: string): Promise<Product | null> => {
  try {
    return await readProduct(id);
  } catch (error) {
    logUnexpected(`product ${id}`, error);
    return null;
  }
});

export const loadBlogForPage = cache(async (id: string) => {
  try {
    return await readBlog(id);
  } catch (error) {
    logUnexpected(`blog ${id}`, error);
    return null;
  }
});
