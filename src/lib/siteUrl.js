/**
 * The public site origin (no trailing slash), used for sitemap.xml,
 * robots.txt and Open Graph URLs. Set NEXT_PUBLIC_SITE_URL; on Vercel the
 * production domain is used when it isn't set. Returns null when unknown.
 */
export function getSiteUrl() {
  const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const raw = process.env.NEXT_PUBLIC_SITE_URL || (vercelDomain ? `https://${vercelDomain}` : "");
  try {
    return raw ? new URL(raw).origin : null;
  } catch {
    return null;
  }
}

// No og:title here on purpose: Next.js fills it from each page's <title>.
// A page that sets its own `openGraph` must spread this, because metadata
// objects replace (not merge with) the parent's.
export const BASE_OPEN_GRAPH = {
  type: "website",
  siteName: "Coffee Mern",
  locale: "en_US",
};

/** Open Graph block for a page with its own preview image. */
export function openGraphWithImage(image) {
  // Relative image URLs need metadataBase, which only exists with a site URL.
  return image && getSiteUrl() ? { ...BASE_OPEN_GRAPH, images: [image] } : BASE_OPEN_GRAPH;
}
