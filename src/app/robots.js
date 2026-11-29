import { getSiteUrl } from "../lib/siteUrl";

export default function robots() {
  const siteUrl = getSiteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/api/images/"],
      // Private or per-user pages, and the JSON API.
      disallow: ["/dashboard", "/admin", "/api/", "/profile", "/checkout", "/auth"],
    },
    ...(siteUrl && { sitemap: `${siteUrl}/sitemap.xml` }),
  };
}
