import { getDb } from "../lib/mongodb";
import { getSiteUrl } from "../lib/siteUrl";
import { listProducts } from "../services/products";

// Rebuilt at most once an hour, so new products and posts show up.
export const revalidate = 3600;

const STATIC_PAGES = ["", "/shop", "/blog", "/about", "/contact"];

async function loadDynamicEntries() {
  try {
    const [products, blogs] = await Promise.all([
      listProducts(),
      (await getDb())
        .collection("blogs")
        .find({}, { projection: { _id: 1, createdAt: 1, updatedAt: 1 } })
        .toArray(),
    ]);
    return [
      ...products.map((product) => ({ path: `/product/${product._id}`, lastModified: product.createdAt })),
      ...blogs.map((blog) => ({ path: `/blog/${blog._id}`, lastModified: blog.updatedAt || blog.createdAt })),
    ];
  } catch (error) {
    // Never fail the build or the request because the database is down.
    console.warn("sitemap: product/blog URLs skipped:", error?.message || error);
    return [];
  }
}

export default async function sitemap() {
  const siteUrl = getSiteUrl();
  if (!siteUrl) return [];

  const entries = [...STATIC_PAGES.map((path) => ({ path })), ...(await loadDynamicEntries())];
  return entries.map(({ path, lastModified }) => ({
    url: `${siteUrl}${path}`,
    ...(lastModified && { lastModified: new Date(lastModified) }),
  }));
}
