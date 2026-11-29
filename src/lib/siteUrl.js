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
