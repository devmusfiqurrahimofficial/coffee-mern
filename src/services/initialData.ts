import { getAllContent } from "./content";
import { listProducts } from "./products";
import { getStoreSettings } from "./settings";

/**
 * Public data every storefront page uses, read from the server caches
 * (tag-invalidated when an admin edits it). Sent with the page so the
 * browser does not need a second round trip. Each part is null if it
 * cannot be loaded (e.g. no database at build time); the browser then
 * fetches it as before.
 */
export async function loadInitialData() {
  const [products, content, settings] = await Promise.allSettled([listProducts(), getAllContent(), getStoreSettings()]);
  const value = <T>(result: PromiseSettledResult<T>): T | null => {
    if (result.status === "fulfilled") return JSON.parse(JSON.stringify(result.value));
    console.warn("Initial data unavailable:", (result.reason as Error)?.message);
    return null;
  };
  return { products: value(products), content: value(content), settings: value(settings) };
}
